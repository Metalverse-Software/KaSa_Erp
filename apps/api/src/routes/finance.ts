import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/db.js";
import { can, tid } from "../lib/auth.js";

const range = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() });

function resolveRange(q: unknown) {
  const r = range.parse(q);
  const to = r.to ?? new Date();
  const from = r.from ?? new Date(new Date(to).setHours(0, 0, 0, 0));
  return { from, to };
}

export const INCOME_CATEGORIES = ["Diğer gelir", "Etkinlik", "Kira geliri"];
export const EXPENSE_CATEGORIES = ["Kira", "Maaş", "Elektrik", "Su", "Doğalgaz", "İnternet", "Tedarikçi", "Vergi", "Bakım / Onarım", "Diğer gider"];

export async function financeRoutes(app: FastifyInstance) {
  app.get("/finance/categories", { preHandler: can("finance.manage", "finance.view") }, async () => ({
    income: INCOME_CATEGORIES,
    expense: EXPENSE_CATEGORIES,
  }));

  app.get("/finance/transactions", { preHandler: can("finance.view", "finance.manage") }, async (req) => {
    const { from, to } = resolveRange(req.query);
    return prisma.transaction.findMany({
      where: { tenantId: tid(req), date: { gte: from, lte: to } },
      orderBy: { date: "desc" },
    });
  });

  app.post("/finance/transactions", { preHandler: can("finance.manage") }, async (req) => {
    const b = z.object({
      type: z.enum(["INCOME", "EXPENSE"]),
      category: z.string().trim().min(1),
      amount: z.coerce.number().positive(),
      note: z.string().optional(),
      date: z.coerce.date().optional(),
    }).parse(req.body);
    return prisma.transaction.create({ data: { ...b, tenantId: tid(req), userId: req.user.sub } });
  });

  app.delete<{ Params: { id: string } }>("/finance/transactions/:id", { preHandler: can("finance.manage") }, async (req) => {
    await prisma.transaction.deleteMany({ where: { id: req.params.id, tenantId: tid(req) } });
    return { ok: true };
  });

  /** Gün sonu / dönem özeti. */
  app.get("/reports/summary", { preHandler: can("finance.view") }, async (req) => {
    const tenantId = tid(req);
    const { from, to } = resolveRange(req.query);

    const [payments, orders, txs, topItems, cogs] = await Promise.all([
      prisma.payment.groupBy({ by: ["method"], where: { tenantId, createdAt: { gte: from, lte: to }, order: { status: "PAID" } }, _sum: { amount: true } }),
      prisma.order.aggregate({ where: { tenantId, status: "PAID", closedAt: { gte: from, lte: to } }, _sum: { total: true, discount: true }, _count: true }),
      prisma.transaction.groupBy({ by: ["type", "category"], where: { tenantId, date: { gte: from, lte: to } }, _sum: { amount: true } }),
      prisma.$queryRaw<{ name: string; qty: number; revenue: number }[]>`
        SELECT i."name", SUM(i."quantity")::float AS qty, SUM(i."quantity" * i."unitPrice")::float AS revenue
        FROM "OrderItem" i JOIN "Order" o ON o."id" = i."orderId"
        WHERE o."tenantId" = ${tenantId} AND o."status" = 'PAID' AND i."status" <> 'CANCELLED'
          AND o."closedAt" BETWEEN ${from} AND ${to}
        GROUP BY i."name" ORDER BY revenue DESC LIMIT 10`,
      prisma.$queryRaw<{ cost: number | null }[]>`
        SELECT SUM(-m."quantity" * COALESCE(m."unitCost", 0))::float AS cost
        FROM "StockMove" m WHERE m."tenantId" = ${tenantId} AND m."type" = 'SALE' AND m."createdAt" BETWEEN ${from} AND ${to}`,
    ]);

    const daily = await prisma.$queryRaw<{ day: string; total: number }[]>`
      SELECT to_char(date_trunc('day', o."closedAt"), 'YYYY-MM-DD') AS day, SUM(o."total")::float AS total
      FROM "Order" o WHERE o."tenantId" = ${tenantId} AND o."status" = 'PAID' AND o."closedAt" BETWEEN ${from} AND ${to}
      GROUP BY 1 ORDER BY 1`;

    const sales = Number(orders._sum.total ?? 0);
    const otherIncome = txs.filter((t) => t.type === "INCOME").reduce((s, t) => s + Number(t._sum.amount ?? 0), 0);
    const expense = txs.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + Number(t._sum.amount ?? 0), 0);
    const costOfGoods = Number(cogs[0]?.cost ?? 0);

    return {
      from, to,
      sales,
      orderCount: orders._count,
      avgTicket: orders._count ? sales / orders._count : 0,
      discount: Number(orders._sum.discount ?? 0),
      byMethod: Object.fromEntries(payments.map((p) => [p.method, Number(p._sum.amount ?? 0)])),
      otherIncome,
      expense,
      costOfGoods,
      grossProfit: sales - costOfGoods,
      net: sales + otherIncome - expense - costOfGoods,
      expenseByCategory: txs.filter((t) => t.type === "EXPENSE").map((t) => ({ category: t.category, amount: Number(t._sum.amount ?? 0) })),
      topItems,
      daily,
    };
  });
}
