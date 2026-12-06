import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../lib/db.js";
import { authenticate, can, tid } from "../lib/auth.js";
import { badRequest, notFound } from "../lib/errors.js";
import { loadProductMap, productListSelect } from "../lib/products.js";
import { createsCycle, unitCost } from "../lib/recipe.js";

const categoryBody = z.object({
  name: z.string().trim().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#f97316"),
  icon: z.string().max(8).nullish(),
  sortOrder: z.number().int().default(0),
});

const num = z.coerce.number();
const productBody = z.object({
  type: z.enum(["SALE", "SEMI", "RAW"]).default("SALE"),
  name: z.string().trim().min(1),
  categoryId: z.string().nullish(),
  description: z.string().nullish(),
  unit: z.string().default("adet"),
  price: num.min(0).default(0),
  cost: num.min(0).default(0),
  vatRate: z.number().int().min(0).max(100).default(10),
  barcode: z.string().trim().nullish().transform((v) => v || null),
  trackStock: z.boolean().default(true),
  minStock: num.min(0).default(0),
  explodeRecipe: z.boolean().default(true),
  showInMenu: z.boolean().default(true),
  active: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  // Data URL (istemci tarafında küçültülmüş). null => görseli sil, undefined => dokunma
  image: z.string().startsWith("data:image/").max(1_500_000).nullish(),
  recipe: z.array(z.object({ componentId: z.string(), quantity: num.positive() })).optional(),
});

export async function catalogRoutes(app: FastifyInstance) {
  // ---- Kategoriler
  app.get("/categories", { preHandler: authenticate }, async (req) =>
    prisma.category.findMany({ where: { tenantId: tid(req) }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
  );
  app.post("/categories", { preHandler: can("products.manage") }, async (req) =>
    prisma.category.create({ data: { ...categoryBody.parse(req.body), tenantId: tid(req) } }),
  );
  app.put<{ Params: { id: string } }>("/categories/:id", { preHandler: can("products.manage") }, async (req) => {
    const r = await prisma.category.updateMany({ where: { id: req.params.id, tenantId: tid(req) }, data: categoryBody.parse(req.body) });
    if (!r.count) throw notFound("Kategori");
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/categories/:id", { preHandler: can("products.manage") }, async (req) => {
    await prisma.category.deleteMany({ where: { id: req.params.id, tenantId: tid(req) } });
    return { ok: true };
  });

  // ---- Ürünler (satış ürünü, yarı mamul, hammadde)
  app.get<{ Querystring: { type?: string } }>("/products", { preHandler: authenticate }, async (req) => {
    const type = z.enum(["SALE", "SEMI", "RAW"]).optional().parse(req.query.type || undefined);
    const [rows, map] = await Promise.all([
      prisma.product.findMany({
        where: { tenantId: tid(req), ...(type ? { type } : {}) },
        select: { ...productListSelect, _count: { select: { recipe: true } } },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      loadProductMap(tid(req)),
    ]);
    return rows.map(({ _count, ...p }) => ({ ...p, recipeCount: _count.recipe, unitCost: unitCost(map, p.id) }));
  });

  app.get<{ Params: { id: string } }>("/products/:id", { preHandler: authenticate }, async (req) => {
    const p = await prisma.product.findFirst({
      where: { id: req.params.id, tenantId: tid(req) },
      select: {
        ...productListSelect,
        recipe: { select: { componentId: true, quantity: true, component: { select: { name: true, unit: true, type: true } } } },
        usedIn: { select: { parent: { select: { id: true, name: true } } } },
      },
    });
    if (!p) throw notFound("Ürün");
    const map = await loadProductMap(tid(req));
    return {
      ...p,
      unitCost: unitCost(map, p.id),
      recipe: p.recipe.map((r) => ({ ...r, lineCost: Number(r.quantity) * unitCost(map, r.componentId) })),
    };
  });

  async function saveRecipe(tenantId: string, productId: string, recipe: { componentId: string; quantity: number }[]) {
    const map = await loadProductMap(tenantId);
    // Önce mevcut reçeteyi haritadan kaldırıp döngü kontrolünü yeni reçeteyle yap.
    const self = map.get(productId);
    if (self) self.recipe = [];
    const seen = new Set<string>();
    for (const r of recipe) {
      if (!map.has(r.componentId)) throw badRequest("Reçetedeki bir bileşen bulunamadı");
      if (seen.has(r.componentId)) throw badRequest("Aynı bileşen reçetede iki kez var");
      seen.add(r.componentId);
      if (createsCycle(map, productId, r.componentId)) throw badRequest("Bu bileşen reçetede döngü oluşturuyor");
    }
    await prisma.$transaction([
      prisma.recipeItem.deleteMany({ where: { parentId: productId, tenantId } }),
      prisma.recipeItem.createMany({ data: recipe.map((r) => ({ ...r, tenantId, parentId: productId })) }),
    ]);
  }

  function imageFields(image: string | null | undefined) {
    if (image === undefined) return {};
    return { imageData: image, imageVersion: { increment: 1 } };
  }

  app.post("/products", { preHandler: can("products.manage") }, async (req) => {
    const { recipe, image, ...data } = productBody.parse(req.body);
    const p = await prisma.product.create({
      data: { ...data, tenantId: tid(req), ...(image ? { imageData: image, imageVersion: 1 } : {}) },
      select: { id: true },
    });
    if (recipe?.length) await saveRecipe(tid(req), p.id, recipe);
    return p;
  });

  app.put<{ Params: { id: string } }>("/products/:id", { preHandler: can("products.manage") }, async (req) => {
    const { recipe, image, ...data } = productBody.partial().parse(req.body);
    const exists = await prisma.product.findFirst({ where: { id: req.params.id, tenantId: tid(req) }, select: { id: true } });
    if (!exists) throw notFound("Ürün");
    await prisma.product.update({ where: { id: req.params.id }, data: { ...data, ...imageFields(image) } });
    if (recipe) await saveRecipe(tid(req), req.params.id, recipe);
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>("/products/:id", { preHandler: can("products.manage") }, async (req) => {
    const where = { id: req.params.id, tenantId: tid(req) };
    const used = await prisma.recipeItem.count({ where: { componentId: req.params.id, tenantId: tid(req) } });
    if (used) throw badRequest("Bu kalem başka reçetelerde kullanılıyor; önce reçetelerden çıkarın");
    const sold = await prisma.orderItem.count({ where: { productId: req.params.id, tenantId: tid(req) } });
    if (sold) {
      // Geçmiş satışlar bozulmasın: silmek yerine pasife al.
      await prisma.product.updateMany({ where, data: { active: false } });
      return { ok: true, archived: true };
    }
    await prisma.product.deleteMany({ where });
    return { ok: true };
  });
}
