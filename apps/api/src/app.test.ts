import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "./app.js";
import { prisma } from "./lib/db.js";

// Gerçek veritabanı ister (DATABASE_URL). Her çalıştırmada benzersiz firma açar.
const run = process.env.DATABASE_URL ? describe : describe.skip;

run("API akışı", () => {
  let app: FastifyInstance;
  let token = "";
  const email = `test-${Date.now()}@kasa.local`;
  const call = async (method: string, url: string, payload?: unknown, t = token) => {
    const r = await app.inject({ method: method as "GET", url: `/api${url}`, payload: payload as object, headers: t ? { authorization: `Bearer ${t}` } : {} });
    return { status: r.statusCode, body: r.json() };
  };

  beforeAll(async () => {
    app = await buildApp();
  });
  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it("firma kaydı, satış, stok düşümü ve rapor", async () => {
    const reg = await call("POST", "/auth/register", { businessName: "Test Kafe", name: "Ali", email, password: "secret1" }, "");
    expect(reg.status).toBe(200);
    token = reg.body.token;

    const products = (await call("GET", "/products")).body as { id: string; name: string; stock: string }[];
    const latte = products.find((p) => p.name === "Latte")!;
    const sut = products.find((p) => p.name === "Süt")!;
    const kofte = products.find((p) => p.name.startsWith("Burger köftesi"))!;
    const kiyma = products.find((p) => p.name === "Dana kıyma")!;
    const burger = products.find((p) => p.name === "Cheeseburger")!;

    const { body: tables } = await call("GET", "/tables");
    const order = await call("POST", "/orders", { tableId: tables.tables[0].id, items: [{ productId: latte.id, quantity: 2 }, { productId: burger.id }] });
    expect(order.status).toBe(200);
    expect(Number(order.body.total)).toBe(585);

    // Aynı masaya ikinci gönderim aynı hesaba eklenir
    const again = await call("POST", "/orders", { tableId: tables.tables[0].id, items: [{ productId: latte.id }] });
    expect(again.body.id).toBe(order.body.id);
    expect(Number(again.body.total)).toBe(705);

    const kitchen = await call("GET", "/kitchen");
    expect(kitchen.body.length).toBeGreaterThan(0);

    const paid = await call("POST", `/orders/${order.body.id}/pay`, { payments: [{ method: "CARD", amount: 200 }, { method: "CASH", amount: 1000 }] });
    expect(paid.body.status).toBe("PAID");

    const after = (await call("GET", "/products")).body as { id: string; stock: string }[];
    const stockOf = (id: string) => Number(after.find((p) => p.id === id)!.stock);
    expect(stockOf(sut.id)).toBeCloseTo(20 - 0.6);
    expect(stockOf(kofte.id)).toBe(19);
    expect(stockOf(kiyma.id)).toBe(8); // köfte önceden üretilmiş sayılır

    // Üretim: 10 köfte -> 1.5 kg kıyma düşer
    const prod = await call("POST", "/stock/produce", { productId: kofte.id, quantity: 10 });
    expect(prod.status).toBe(200);
    const after2 = (await call("GET", "/products")).body as { id: string; stock: string }[];
    expect(Number(after2.find((p) => p.id === kiyma.id)!.stock)).toBeCloseTo(6.5);

    await call("POST", "/finance/transactions", { type: "EXPENSE", category: "Kira", amount: 100 });
    const rep = await call("GET", "/reports/summary");
    expect(rep.body.sales).toBe(705);
    expect(rep.body.byMethod).toEqual({ CARD: 200, CASH: 505 });
    expect(rep.body.expense).toBe(100);
  });

  it("yetkisiz rol engellenir ve firmalar birbirini görmez", async () => {
    const roles = (await call("GET", "/roles")).body as { id: string; name: string }[];
    const mutfak = roles.find((r) => r.name === "Mutfak")!;
    await call("POST", "/users", { name: "Şef", email: `chef-${email}`, password: "secret1", roleId: mutfak.id });
    const login = await call("POST", "/auth/login", { email: `chef-${email}`, password: "secret1" }, "");
    const chef = login.body.token;
    expect((await call("GET", "/kitchen", undefined, chef)).status).toBe(200);
    expect((await call("POST", "/orders", { items: [] }, chef)).status).toBe(403);
    expect((await call("GET", "/reports/summary", undefined, chef)).status).toBe(403);

    const other = await call("POST", "/auth/register", { businessName: "Başka Firma", name: "Veli", email: `other-${email}`, password: "secret1" }, "");
    const mine = (await call("GET", "/products")).body as { id: string }[];
    const r = await call("PUT", `/products/${mine[0].id}`, { name: "hack" }, other.body.token);
    expect(r.status).toBe(404);
  });
});
