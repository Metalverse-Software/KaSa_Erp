import { describe, expect, it } from "vitest";
import { consumption, createsCycle, unitCost, type ProductMap, type RecipeProduct } from "./recipe.js";

const P = (id: string, type: RecipeProduct["type"], cost: number, recipe: [string, number][] = [], extra: Partial<RecipeProduct> = {}): [string, RecipeProduct] => [
  id,
  { id, type, cost, trackStock: true, explodeRecipe: true, recipe: recipe.map(([componentId, quantity]) => ({ componentId, quantity })), ...extra },
];

const map: ProductMap = new Map([
  P("kiyma", "RAW", 500),
  P("ekmek", "RAW", 10),
  P("mayonez", "RAW", 100),
  P("kofte", "SEMI", 0, [["kiyma", 0.15]], { explodeRecipe: false }),
  P("sos", "SEMI", 0, [["mayonez", 0.5]], { explodeRecipe: true }),
  P("burger", "SALE", 0, [["ekmek", 1], ["kofte", 1], ["sos", 0.04]], { trackStock: false }),
  P("su", "SALE", 3),
]);

describe("reçete motoru", () => {
  it("satışta yarı mamulü stoktan düşer, anlık sosu açar", () => {
    const c = consumption(map, "burger", 2);
    expect(c.get("ekmek")).toBe(2);
    expect(c.get("kofte")).toBe(2);
    expect(c.has("kiyma")).toBe(false);
    expect(c.get("mayonez")).toBeCloseTo(0.04);
  });

  it("üretimde kök reçeteyi açar", () => {
    const c = consumption(map, "kofte", 10, { forProduction: true });
    expect(c.get("kiyma")).toBeCloseTo(1.5);
    expect(c.has("kofte")).toBe(false);
  });

  it("reçetesiz ürün kendi stoğundan düşer", () => {
    expect(consumption(map, "su", 3).get("su")).toBe(3);
  });

  it("çok seviyeli maliyet hesaplar", () => {
    // ekmek 10 + köfte 0.15*500=75 + sos 0.04*(0.5*100)=2
    expect(unitCost(map, "burger")).toBeCloseTo(87);
  });

  it("döngüyü yakalar", () => {
    expect(createsCycle(map, "kiyma", "burger")).toBe(true);
    expect(createsCycle(map, "burger", "su")).toBe(false);
  });
});
