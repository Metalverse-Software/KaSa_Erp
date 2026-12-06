import type { FastifyInstance } from "fastify";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/db.js";
import { can, tid } from "../lib/auth.js";
import { badRequest, HttpError, notFound } from "../lib/errors.js";
import { deductStockForOrder } from "../lib/stock.js";

type Tx = Prisma.TransactionClient;

const itemInput = z.object({
  productId: z.string(),
  quantity: z.coerce.number().positive().default(1),
  note: z.string().max(200).optional(),
});

const orderInclude = {
  items: { orderBy: { createdAt: "asc" } },
  payments: { orderBy: { createdAt: "asc" } },
  table: { select: { id: true, name: true } },
  user: { select: { name: true } },
} satisfies Prisma.OrderInclude;

async function recalc(tx: Tx, orderId: string) {
  const o = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { items: true } });
  const sub = o.items.filter((i) => i.status !== "CANCELLED").reduce((s, i) => s + Number(i.unitPrice) * Number(i.quantity), 0);
  const discount = Math.min(Number(o.discount), sub);
  await tx.order.update({ where: { id: orderId }, data: { total: Math.round((sub - discount) * 100) / 100, discount } });
}

async function addItems(tx: Tx, tenantId: string, orderId: string, items: z.infer<typeof itemInput>[]) {
  const products = await tx.product.findMany({
    where: { tenantId, id: { in: items.map((i) => i.productId) }, active: true, type: { in: ["SALE", "SEMI"] } },
    select: { id: true, name: true, price: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  for (const it of items) {
    const p = byId.get(it.productId);
    if (!p) throw badRequest("Ürün bulunamadı veya satışa kapalı");
    await tx.orderItem.create({
      data: { tenantId, orderId, productId: p.id, name: p.name, unitPrice: p.price, quantity: it.quantity, note: it.note },
    });
  }
}

async function nextNo(tx: Tx, tenantId: string) {
  const last = await tx.order.aggregate({ where: { tenantId }, _max: { no: true } });
  return (last._max.no ?? 0) + 1;
}

async function getOpen(tx: Tx, tenantId: string, id: string) {
  const o = await tx.order.findFirst({ where: { id, tenantId } });
  if (!o) throw notFound("Sipariş");
  if (o.status !== "OPEN") throw badRequest("Sipariş kapalı");
  return o;
}

/** Serializable olmayan eşzamanlı fiş no çakışmasında bir kez daha dene. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
}

export async function orderRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { status?: string; limit?: string } }>("/orders", { preHandler: can("pos.sell", "finance.view") }, async (req) => {
    const status = z.enum(["OPEN", "PAID", "CANCELLED"]).optional().parse(req.query.status || undefined);
    return prisma.order.findMany({
      where: { tenantId: tid(req), ...(status ? { status } : {}) },
      include: orderInclude,
      orderBy: { createdAt: "desc" },
      take: Math.min(Number(req.query.limit ?? 100), 500),
    });
  });

  app.get<{ Params: { id: string } }>("/orders/:id", { preHandler: can("pos.sell", "finance.view") }, async (req) => {
    const o = await prisma.order.findFirst({ where: { id: req.params.id, tenantId: tid(req) }, include: orderInclude });
    if (!o) throw notFound("Sipariş");
    return o;
  });

  /** Yeni sipariş. Masada açık hesap varsa kalemler ona eklenir. */
  app.post("/orders", { preHandler: can("pos.sell") }, async (req) => {
    const b = z.object({ tableId: z.string().nullish(), items: z.array(itemInput).default([]), note: z.string().optional() }).parse(req.body);
    const tenantId = tid(req);
    const id = await withRetry(() =>
      prisma.$transaction(async (tx) => {
        if (b.tableId) {
          const table = await tx.diningTable.findFirst({ where: { id: b.tableId, tenantId } });
          if (!table) throw notFound("Masa");
          const open = await tx.order.findFirst({ where: { tenantId, tableId: b.tableId, status: "OPEN" } });
          if (open) {
            await addItems(tx, tenantId, open.id, b.items);
            await recalc(tx, open.id);
            return open.id;
          }
        }
        const o = await tx.order.create({
          data: { tenantId, no: await nextNo(tx, tenantId), tableId: b.tableId ?? null, userId: req.user.sub, note: b.note },
        });
        await addItems(tx, tenantId, o.id, b.items);
        await recalc(tx, o.id);
        return o.id;
      }),
    );
    return prisma.order.findUniqueOrThrow({ where: { id }, include: orderInclude });
  });

  app.post<{ Params: { id: string } }>("/orders/:id/items", { preHandler: can("pos.sell") }, async (req) => {
    const items = z.array(itemInput).min(1).parse(req.body);
    await prisma.$transaction(async (tx) => {
      await getOpen(tx, tid(req), req.params.id);
      await addItems(tx, tid(req), req.params.id, items);
      await recalc(tx, req.params.id);
    });
    return prisma.order.findUniqueOrThrow({ where: { id: req.params.id }, include: orderInclude });
  });

  /** Kalem adedi değiştir. Mutfağa gitmiş (NEW dışı) kalemi azaltmak iptal yetkisi ister. */
  app.patch<{ Params: { id: string; itemId: string } }>("/orders/:id/items/:itemId", { preHandler: can("pos.sell") }, async (req) => {
    const b = z.object({ quantity: z.coerce.number().min(0) }).parse(req.body);
    await prisma.$transaction(async (tx) => {
      await getOpen(tx, tid(req), req.params.id);
      const it = await tx.orderItem.findFirst({ where: { id: req.params.itemId, orderId: req.params.id } });
      if (!it) throw notFound("Kalem");
      const reducing = b.quantity < Number(it.quantity);
      if (reducing && it.status !== "NEW" && !req.user.owner && !req.user.perms.includes("pos.cancel")) {
        throw new HttpError(403, "Hazırlanan kalemi azaltmak için iptal yetkisi gerekli");
      }
      if (b.quantity === 0) await tx.orderItem.update({ where: { id: it.id }, data: { status: "CANCELLED" } });
      else await tx.orderItem.update({ where: { id: it.id }, data: { quantity: b.quantity } });
      await recalc(tx, req.params.id);
    });
    return prisma.order.findUniqueOrThrow({ where: { id: req.params.id }, include: orderInclude });
  });

  app.post<{ Params: { id: string } }>("/orders/:id/discount", { preHandler: can("pos.discount") }, async (req) => {
    const b = z.object({ amount: z.coerce.number().min(0).optional(), percent: z.coerce.number().min(0).max(100).optional() }).parse(req.body);
    await prisma.$transaction(async (tx) => {
      await getOpen(tx, tid(req), req.params.id);
      const items = await tx.orderItem.findMany({ where: { orderId: req.params.id, status: { not: "CANCELLED" } } });
      const sub = items.reduce((s, i) => s + Number(i.unitPrice) * Number(i.quantity), 0);
      const discount = b.percent !== undefined ? Math.round(sub * b.percent) / 100 : (b.amount ?? 0);
      await tx.order.update({ where: { id: req.params.id }, data: { discount } });
      await recalc(tx, req.params.id);
    });
    return prisma.order.findUniqueOrThrow({ where: { id: req.params.id }, include: orderInclude });
  });

  app.post<{ Params: { id: string } }>("/orders/:id/move", { preHandler: can("pos.sell") }, async (req) => {
    const b = z.object({ tableId: z.string() }).parse(req.body);
    await prisma.$transaction(async (tx) => {
      await getOpen(tx, tid(req), req.params.id);
      const t = await tx.diningTable.findFirst({ where: { id: b.tableId, tenantId: tid(req) } });
      if (!t) throw notFound("Masa");
      const busy = await tx.order.findFirst({ where: { tableId: b.tableId, status: "OPEN", id: { not: req.params.id } } });
      if (busy) {
        // Hedef masa doluysa hesapları birleştir.
        await tx.orderItem.updateMany({ where: { orderId: req.params.id }, data: { orderId: busy.id } });
        await tx.payment.updateMany({ where: { orderId: req.params.id }, data: { orderId: busy.id } });
        await tx.order.update({ where: { id: req.params.id }, data: { status: "CANCELLED", note: `Masa ${t.name} ile birleştirildi`, closedAt: new Date() } });
        await recalc(tx, busy.id);
      } else {
        await tx.order.update({ where: { id: req.params.id }, data: { tableId: b.tableId } });
      }
    });
    return { ok: true };
  });

  /** Ödeme al. Toplam ödeme tutara ulaşınca sipariş kapanır ve stok düşülür. */
  app.post<{ Params: { id: string } }>("/orders/:id/pay", { preHandler: can("pos.sell") }, async (req) => {
    const b = z.object({
      payments: z.array(z.object({ method: z.enum(["CASH", "CARD"]), amount: z.coerce.number().positive() })).min(1),
    }).parse(req.body);
    const tenantId = tid(req);
    await prisma.$transaction(async (tx) => {
      const o = await getOpen(tx, tenantId, req.params.id);
      const items = await tx.orderItem.count({ where: { orderId: o.id, status: { not: "CANCELLED" } } });
      if (!items) throw badRequest("Boş sipariş ödenemez");
      const prev = await tx.payment.aggregate({ where: { orderId: o.id }, _sum: { amount: true } });
      const already = Number(prev._sum.amount ?? 0);
      const remaining = Math.round((Number(o.total) - already) * 100) / 100;
      // Nakit fazlası para üstüdür: ödemeyi kalan tutara kırp.
      let left = remaining;
      for (const p of b.payments) {
        const amt = Math.min(p.amount, left);
        if (amt <= 0) break;
        await tx.payment.create({ data: { tenantId, orderId: o.id, method: p.method, amount: amt } });
        left = Math.round((left - amt) * 100) / 100;
      }
      if (left <= 0) {
        await tx.order.update({ where: { id: o.id }, data: { status: "PAID", closedAt: new Date() } });
        await deductStockForOrder(tx, tenantId, o.id, req.user.sub);
      }
    });
    return prisma.order.findUniqueOrThrow({ where: { id: req.params.id }, include: orderInclude });
  });

  app.post<{ Params: { id: string } }>("/orders/:id/cancel", { preHandler: can("pos.cancel") }, async (req) => {
    await prisma.$transaction(async (tx) => {
      const o = await getOpen(tx, tid(req), req.params.id);
      await tx.payment.deleteMany({ where: { orderId: o.id } });
      await tx.orderItem.updateMany({ where: { orderId: o.id }, data: { status: "CANCELLED" } });
      await tx.order.update({ where: { id: o.id }, data: { status: "CANCELLED", closedAt: new Date() } });
    });
    return { ok: true };
  });

  // ---- Mutfak ekranı
  app.get("/kitchen", { preHandler: can("kitchen.view") }, async (req) => {
    const since = new Date(Date.now() - 12 * 3600_000);
    return prisma.order.findMany({
      where: { tenantId: tid(req), status: { not: "CANCELLED" }, createdAt: { gte: since }, items: { some: { status: { in: ["NEW", "PREPARING", "READY"] } } } },
      select: {
        id: true, no: true, createdAt: true, note: true,
        table: { select: { name: true } },
        items: { where: { status: { in: ["NEW", "PREPARING", "READY"] } }, orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "asc" },
    });
  });

  app.patch<{ Params: { itemId: string } }>("/kitchen/items/:itemId", { preHandler: can("kitchen.view", "pos.sell") }, async (req) => {
    const b = z.object({ status: z.enum(["NEW", "PREPARING", "READY", "SERVED"]) }).parse(req.body);
    const r = await prisma.orderItem.updateMany({ where: { id: req.params.itemId, tenantId: tid(req), status: { not: "CANCELLED" } }, data: { status: b.status } });
    if (!r.count) throw notFound("Kalem");
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/kitchen/orders/:id/bump", { preHandler: can("kitchen.view", "pos.sell") }, async (req) => {
    const b = z.object({ status: z.enum(["PREPARING", "READY", "SERVED"]) }).parse(req.body);
    await prisma.orderItem.updateMany({
      where: { orderId: req.params.id, tenantId: tid(req), status: { in: ["NEW", "PREPARING", "READY"] } },
      data: { status: b.status },
    });
    return { ok: true };
  });
}
