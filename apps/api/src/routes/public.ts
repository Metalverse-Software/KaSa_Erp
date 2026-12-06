import type { FastifyInstance } from "fastify";
import { prisma } from "../lib/db.js";
import { notFound } from "../lib/errors.js";

/** Oturum gerektirmeyen uçlar: QR menü ve ürün görselleri. */
export async function publicRoutes(app: FastifyInstance) {
  app.get<{ Params: { slug: string } }>("/public/menu/:slug", async (req) => {
    const tenant = await prisma.tenant.findUnique({
      where: { slug: req.params.slug },
      select: { id: true, name: true, phone: true, address: true },
    });
    if (!tenant) throw notFound("Menü");
    const [categories, products] = await Promise.all([
      prisma.category.findMany({ where: { tenantId: tenant.id }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
      prisma.product.findMany({
        where: { tenantId: tenant.id, active: true, showInMenu: true, type: "SALE" },
        select: { id: true, name: true, description: true, price: true, categoryId: true, imageVersion: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
    ]);
    const { id: _id, ...t } = tenant;
    return { tenant: t, categories: categories.map(({ tenantId: _t, ...c }) => c), products };
  });

  app.get<{ Params: { id: string } }>("/public/img/:id", async (req, reply) => {
    const p = await prisma.product.findUnique({ where: { id: req.params.id }, select: { imageData: true } });
    const m = p?.imageData?.match(/^data:(image\/[a-z+]+);base64,(.*)$/);
    if (!m) throw notFound("Görsel");
    reply.header("Cache-Control", "public, max-age=31536000, immutable");
    reply.type(m[1]);
    return Buffer.from(m[2], "base64");
  });
}
