import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/db.js";
import { authenticate, can, tid } from "../lib/auth.js";
import { badRequest } from "../lib/errors.js";

export async function tableRoutes(app: FastifyInstance) {
  app.get("/tables", { preHandler: authenticate }, async (req) => {
    const [areas, tables] = await Promise.all([
      prisma.area.findMany({ where: { tenantId: tid(req) }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
      prisma.diningTable.findMany({
        where: { tenantId: tid(req) },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          orders: {
            where: { status: "OPEN" },
            select: { id: true, total: true, createdAt: true, _count: { select: { items: true } }, payments: { select: { amount: true } } },
          },
        },
      }),
    ]);
    return {
      areas,
      tables: tables.map(({ orders, ...t }) => {
        const o = orders[0];
        return {
          ...t,
          openOrder: o
            ? { id: o.id, total: o.total, createdAt: o.createdAt, itemCount: o._count.items, paid: o.payments.reduce((s, p) => s + Number(p.amount), 0) }
            : null,
        };
      }),
    };
  });

  const areaBody = z.object({ name: z.string().trim().min(1), sortOrder: z.number().int().default(0) });
  app.post("/areas", { preHandler: can("tables.manage") }, async (req) =>
    prisma.area.create({ data: { ...areaBody.parse(req.body), tenantId: tid(req) } }),
  );
  app.put<{ Params: { id: string } }>("/areas/:id", { preHandler: can("tables.manage") }, async (req) => {
    await prisma.area.updateMany({ where: { id: req.params.id, tenantId: tid(req) }, data: areaBody.parse(req.body) });
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/areas/:id", { preHandler: can("tables.manage") }, async (req) => {
    await prisma.area.deleteMany({ where: { id: req.params.id, tenantId: tid(req) } });
    return { ok: true };
  });

  const tableBody = z.object({
    name: z.string().trim().min(1),
    areaId: z.string().nullish(),
    seats: z.number().int().min(1).default(4),
    sortOrder: z.number().int().default(0),
  });
  app.post("/tables", { preHandler: can("tables.manage") }, async (req) =>
    prisma.diningTable.create({ data: { ...tableBody.parse(req.body), tenantId: tid(req) } }),
  );
  app.post("/tables/bulk", { preHandler: can("tables.manage") }, async (req) => {
    const b = z.object({ areaId: z.string().nullish(), prefix: z.string().default("M"), count: z.number().int().min(1).max(100) }).parse(req.body);
    const existing = await prisma.diningTable.count({ where: { tenantId: tid(req), areaId: b.areaId ?? null } });
    await prisma.diningTable.createMany({
      data: Array.from({ length: b.count }, (_, i) => ({
        tenantId: tid(req), areaId: b.areaId ?? null, name: `${b.prefix}${existing + i + 1}`, sortOrder: existing + i,
      })),
    });
    return { ok: true };
  });
  app.put<{ Params: { id: string } }>("/tables/:id", { preHandler: can("tables.manage") }, async (req) => {
    await prisma.diningTable.updateMany({ where: { id: req.params.id, tenantId: tid(req) }, data: tableBody.parse(req.body) });
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/tables/:id", { preHandler: can("tables.manage") }, async (req) => {
    const open = await prisma.order.count({ where: { tableId: req.params.id, tenantId: tid(req), status: "OPEN" } });
    if (open) throw badRequest("Masada açık hesap var");
    await prisma.diningTable.deleteMany({ where: { id: req.params.id, tenantId: tid(req) } });
    return { ok: true };
  });
}
