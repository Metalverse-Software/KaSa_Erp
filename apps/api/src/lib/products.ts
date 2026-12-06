import type { Prisma } from "@prisma/client";
import { prisma } from "./db.js";
import type { ProductMap } from "./recipe.js";

type Tx = Prisma.TransactionClient | typeof prisma;

/** Firmanın tüm ürünlerini reçeteleriyle belleğe alır (MVP ölçeğinde yeterli). */
export async function loadProductMap(tenantId: string, db: Tx = prisma): Promise<ProductMap> {
  const rows = await db.product.findMany({
    where: { tenantId },
    select: {
      id: true, type: true, trackStock: true, explodeRecipe: true, cost: true,
      recipe: { select: { componentId: true, quantity: true } },
    },
  });
  return new Map(
    rows.map((r) => [
      r.id,
      {
        id: r.id,
        type: r.type,
        trackStock: r.trackStock,
        explodeRecipe: r.explodeRecipe,
        cost: Number(r.cost),
        recipe: r.recipe.map((x) => ({ componentId: x.componentId, quantity: Number(x.quantity) })),
      },
    ]),
  );
}

/** Liste sorgularında görsel verisini taşımamak için kullanılan alan seçimi. */
export const productListSelect = {
  id: true, categoryId: true, type: true, name: true, description: true, unit: true, price: true,
  cost: true, vatRate: true, barcode: true, trackStock: true, stock: true, minStock: true,
  explodeRecipe: true, showInMenu: true, active: true, sortOrder: true, imageVersion: true,
} satisfies Prisma.ProductSelect;
