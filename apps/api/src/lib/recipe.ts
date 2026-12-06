/**
 * Reçete motoru. Saf fonksiyonlar: veritabanından bağımsız test edilebilir.
 *
 * Kurallar:
 *  - Reçetesi olan SATIŞ ürünü satıldığında reçetesi açılır (bileşenleri düşülür).
 *  - Reçetesi olan YARI MAMUL: explodeRecipe=true ise anında açılır (ör. sos her seferinde hazırlanır),
 *    false ise önceden "üretim" ile stoğa girilmiştir ve kendi stoğundan düşülür.
 *  - HAMMADDE ve reçetesiz ürünler kendi stoğundan düşülür (trackStock=true ise).
 */
export type RecipeProduct = {
  id: string;
  type: "SALE" | "SEMI" | "RAW";
  trackStock: boolean;
  explodeRecipe: boolean;
  cost: number;
  recipe: { componentId: string; quantity: number }[];
};

export type ProductMap = Map<string, RecipeProduct>;
const MAX_DEPTH = 10;

function shouldExplode(p: RecipeProduct, isRoot: boolean, forProduction: boolean) {
  if (!p.recipe.length) return false;
  if (forProduction && isRoot) return true; // üretimde kökün reçetesi her zaman açılır
  if (p.type === "SALE") return true;
  if (p.type === "SEMI") return p.explodeRecipe;
  return false;
}

/** Bir ürünün `qty` birimi için stoktan düşülecek miktarlar (productId -> miktar). */
export function consumption(
  products: ProductMap,
  productId: string,
  qty: number,
  opts: { forProduction?: boolean } = {},
  out = new Map<string, number>(),
  depth = 0,
): Map<string, number> {
  if (depth > MAX_DEPTH) throw new Error("Reçete döngüsü tespit edildi");
  const p = products.get(productId);
  if (!p) return out;
  if (shouldExplode(p, depth === 0, !!opts.forProduction)) {
    for (const r of p.recipe) consumption(products, r.componentId, qty * r.quantity, opts, out, depth + 1);
  } else if (p.trackStock) {
    out.set(p.id, (out.get(p.id) ?? 0) + qty);
  }
  return out;
}

/** Reçeteden birim maliyet. Reçetesi yoksa ürünün kendi maliyet alanı. */
export function unitCost(products: ProductMap, productId: string, depth = 0): number {
  if (depth > MAX_DEPTH) throw new Error("Reçete döngüsü tespit edildi");
  const p = products.get(productId);
  if (!p) return 0;
  if (!p.recipe.length) return p.cost;
  return p.recipe.reduce((sum, r) => sum + r.quantity * unitCost(products, r.componentId, depth + 1), 0);
}

/** parentId'nin reçetesine componentId eklenirse döngü oluşur mu? */
export function createsCycle(products: ProductMap, parentId: string, componentId: string): boolean {
  if (parentId === componentId) return true;
  const stack = [componentId];
  const seen = new Set<string>();
  while (stack.length) {
    const id = stack.pop()!;
    if (id === parentId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    products.get(id)?.recipe.forEach((r) => stack.push(r.componentId));
  }
  return false;
}
