import type { Prisma, StockMoveType } from "@prisma/client";
import { loadProductMap } from "./products.js";
import { consumption, unitCost } from "./recipe.js";

type Tx = Prisma.TransactionClient;

export async function applyMoves(
  tx: Tx,
  tenantId: string,
  moves: { productId: string; quantity: number; type: StockMoveType; unitCost?: number; note?: string; orderId?: string; userId?: string }[],
) {
  for (const m of moves) {
    if (!m.quantity) continue;
    await tx.product.update({ where: { id: m.productId }, data: { stock: { increment: m.quantity } } });
    await tx.stockMove.create({ data: { tenantId, ...m } });
  }
}

/** Ödemesi tamamlanan siparişin reçetelerini açıp stoktan düşer. */
export async function deductStockForOrder(tx: Tx, tenantId: string, orderId: string, userId?: string) {
  const items = await tx.orderItem.findMany({ where: { orderId, tenantId, status: { not: "CANCELLED" } } });
  const map = await loadProductMap(tenantId, tx);
  const total = new Map<string, number>();
  for (const it of items) consumption(map, it.productId, Number(it.quantity), {}, total);
  await applyMoves(
    tx,
    tenantId,
    [...total].map(([productId, q]) => ({ productId, quantity: -q, type: "SALE" as const, unitCost: unitCost(map, productId), orderId, userId })),
  );
}

/** Yarı mamul / ürün üretimi: bileşenler düşer, üretilen ürün stoğa girer. */
export async function produce(tx: Tx, tenantId: string, productId: string, qty: number, userId?: string, note?: string) {
  const map = await loadProductMap(tenantId, tx);
  const p = map.get(productId);
  if (!p || !p.recipe.length) throw new Error("Üretim için ürünün reçetesi olmalı");
  const used = consumption(map, productId, qty, { forProduction: true });
  const cost = unitCost(map, productId);
  await applyMoves(tx, tenantId, [
    ...[...used].map(([id, q]) => ({ productId: id, quantity: -q, type: "PRODUCTION_OUT" as const, unitCost: unitCost(map, id), userId, note })),
    { productId, quantity: qty, type: "PRODUCTION_IN" as const, unitCost: cost, userId, note },
  ]);
}
