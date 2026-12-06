import type { Prisma } from "@prisma/client";

/** Yeni firmaya örnek veri: kategori, hammadde, yarı mamul, reçeteli ürün, masa. Kullanıcı silebilir. */
export async function seedStarterData(tx: Prisma.TransactionClient, tenantId: string, businessType: "RESTAURANT" | "RETAIL") {
  if (businessType === "RETAIL") {
    const cat = await tx.category.create({ data: { tenantId, name: "Tişört", color: "#6366f1", icon: "👕" } });
    const cat2 = await tx.category.create({ data: { tenantId, name: "Pantolon", color: "#0ea5e9", icon: "👖", sortOrder: 1 } });
    await tx.product.createMany({
      data: [
        { tenantId, categoryId: cat.id, name: "Basic Tişört", price: 399, cost: 150, vatRate: 10, stock: 40 },
        { tenantId, categoryId: cat.id, name: "Oversize Tişört", price: 549, cost: 210, vatRate: 10, stock: 25 },
        { tenantId, categoryId: cat2.id, name: "Slim Fit Jean", price: 1199, cost: 480, vatRate: 10, stock: 18 },
      ],
    });
    return;
  }

  const [sicak, soguk, yemek, tatli] = await Promise.all([
    tx.category.create({ data: { tenantId, name: "Sıcak İçecekler", color: "#f97316", icon: "☕", sortOrder: 0 } }),
    tx.category.create({ data: { tenantId, name: "Soğuk İçecekler", color: "#0ea5e9", icon: "🧊", sortOrder: 1 } }),
    tx.category.create({ data: { tenantId, name: "Yemekler", color: "#ef4444", icon: "🍔", sortOrder: 2 } }),
    tx.category.create({ data: { tenantId, name: "Tatlılar", color: "#ec4899", icon: "🍰", sortOrder: 3 } }),
  ]);

  const raw = async (name: string, unit: string, cost: number, stock: number, minStock = 0) =>
    tx.product.create({ data: { tenantId, type: "RAW", name, unit, cost, stock, minStock, showInMenu: false } });

  const kahve = await raw("Espresso çekirdeği", "kg", 900, 5, 1);
  const sut = await raw("Süt", "lt", 38, 20, 5);
  const kiyma = await raw("Dana kıyma", "kg", 520, 8, 2);
  const ekmek = await raw("Hamburger ekmeği", "adet", 9, 60, 20);
  const cheddar = await raw("Cheddar", "kg", 420, 3, 1);
  const patates = await raw("Patates", "kg", 22, 25, 5);
  const yag = await raw("Kızartma yağı", "lt", 85, 15, 3);
  const mayonez = await raw("Mayonez", "kg", 160, 4, 1);
  const ketcap = await raw("Ketçap", "kg", 120, 4, 1);
  await raw("Şişe su", "adet", 4, 100, 24);

  // Yarı mamuller
  const kofte = await tx.product.create({
    data: { tenantId, type: "SEMI", name: "Burger köftesi (150 gr)", unit: "adet", explodeRecipe: false, stock: 20, showInMenu: false },
  });
  await tx.recipeItem.create({ data: { tenantId, parentId: kofte.id, componentId: kiyma.id, quantity: 0.15 } });
  const sos = await tx.product.create({
    data: { tenantId, type: "SEMI", name: "Burger sosu", unit: "kg", explodeRecipe: true, showInMenu: false },
  });
  await tx.recipeItem.createMany({
    data: [
      { tenantId, parentId: sos.id, componentId: mayonez.id, quantity: 0.6 },
      { tenantId, parentId: sos.id, componentId: ketcap.id, quantity: 0.4 },
    ],
  });

  const sale = async (categoryId: string, name: string, price: number, recipe: [string, number][] = [], extra: Partial<Prisma.ProductUncheckedCreateInput> = {}) => {
    const p = await tx.product.create({ data: { tenantId, categoryId, name, price, trackStock: false, ...extra } });
    if (recipe.length) await tx.recipeItem.createMany({ data: recipe.map(([componentId, quantity]) => ({ tenantId, parentId: p.id, componentId, quantity })) });
    return p;
  };

  await sale(sicak.id, "Espresso", 85, [[kahve.id, 0.009]]);
  await sale(sicak.id, "Latte", 120, [[kahve.id, 0.018], [sut.id, 0.2]]);
  await sale(sicak.id, "Cappuccino", 115, [[kahve.id, 0.018], [sut.id, 0.15]]);
  await sale(sicak.id, "Türk Kahvesi", 90, []);
  await sale(soguk.id, "Ice Latte", 135, [[kahve.id, 0.018], [sut.id, 0.2]]);
  await sale(soguk.id, "Limonata", 95, []);
  await sale(soguk.id, "Su", 25, [], { trackStock: false });
  await sale(yemek.id, "Cheeseburger", 345, [[ekmek.id, 1], [kofte.id, 1], [cheddar.id, 0.03], [sos.id, 0.03]]);
  await sale(yemek.id, "Patates Kızartması", 120, [[patates.id, 0.25], [yag.id, 0.03]]);
  await sale(tatli.id, "San Sebastian", 170, []);
  await sale(tatli.id, "Brownie", 140, []);

  const salon = await tx.area.create({ data: { tenantId, name: "Salon", sortOrder: 0 } });
  const bahce = await tx.area.create({ data: { tenantId, name: "Bahçe", sortOrder: 1 } });
  await tx.diningTable.createMany({
    data: [
      ...Array.from({ length: 8 }, (_, i) => ({ tenantId, areaId: salon.id, name: `S${i + 1}`, sortOrder: i })),
      ...Array.from({ length: 6 }, (_, i) => ({ tenantId, areaId: bahce.id, name: `B${i + 1}`, sortOrder: i })),
    ],
  });
}
