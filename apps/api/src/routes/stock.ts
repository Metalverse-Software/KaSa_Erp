import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/db.js";
import { can, tid } from "../lib/auth.js";
import { badRequest, notFound } from "../lib/errors.js";
import { applyMoves, produce } from "../lib/stock.js";

export async function stockRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { productId?: string } }>("/stock/moves", { preHandler: can("stock.manage") }, async (req) =>
    prisma.stockMove.findMany({
      where: { tenantId: tid(req), ...(req.query.productId ? { productId: req.query.productId } : {}) },
      include: { product: { select: { name: true, unit: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  );

  app.post("/stock/moves", { preHandler: can("stock.manage") }, async (req) => {
    const b = z.object({
      productId: z.string(),
      type: z.enum(["PURCHASE", "ADJUST", "WASTE", "COUNT"]),
      quantity: z.coerce.number(), // COUNT için: sayılan miktar
      unitCost: z.coerce.number().min(0).optional(),
      note: z.string().optional(),
    }).parse(req.body);
    const p = await prisma.product.findFirst({ where: { id: b.productId, tenantId: tid(req) } });
    if (!p) throw notFound("Ürün");

    await prisma.$transaction(async (tx) => {
      let qty = b.quantity;
      let type = b.type as "PURCHASE" | "ADJUST" | "WASTE";
      if (b.type === "COUNT") {
        qty = b.quantity - Number(p.stock);
        type = "ADJUST";
      } else if (b.type === "WASTE") qty = -Math.abs(qty);
      else if (b.type === "PURCHASE") {
        if (qty <= 0) throw badRequest("Giriş miktarı pozitif olmalı");
        if (b.unitCost !== undefined) {
          // Ağırlıklı ortalama maliyet
          const cur = Math.max(Number(p.stock), 0);
          const newCost = cur + qty > 0 ? (cur * Number(p.cost) + qty * b.unitCost) / (cur + qty) : b.unitCost;
          await tx.product.update({ where: { id: p.id }, data: { cost: newCost } });
        }
      }
      await applyMoves(tx, tid(req), [{ productId: p.id, quantity: qty, type, unitCost: b.unitCost, note: b.note, userId: req.user.sub }]);
    });
    return { ok: true };
  });

  app.post("/stock/produce", { preHandler: can("stock.manage") }, async (req) => {
    const b = z.object({ productId: z.string(), quantity: z.coerce.number().positive(), note: z.string().optional() }).parse(req.body);
    const p = await prisma.product.findFirst({ where: { id: b.productId, tenantId: tid(req) }, select: { id: true } });
    if (!p) throw notFound("Ürün");
    try {
      await prisma.$transaction((tx) => produce(tx, tid(req), b.productId, b.quantity, req.user.sub, b.note));
    } catch (e) {
      throw badRequest((e as Error).message);
    }
    return { ok: true };
  });
}
