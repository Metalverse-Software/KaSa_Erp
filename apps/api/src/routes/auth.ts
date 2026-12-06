import type { FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { DEFAULT_ROLES } from "@kasa/shared";
import { prisma } from "../lib/db.js";
import { authenticate, type JwtUser } from "../lib/auth.js";
import { HttpError } from "../lib/errors.js";
import { seedStarterData } from "../lib/starter.js";

const slugify = (s: string) =>
  s.toLocaleLowerCase("tr-TR")
    .replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "firma";

async function uniqueSlug(base: string) {
  let slug = base;
  for (let i = 2; await prisma.tenant.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
  return slug;
}

export async function sessionFor(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    include: { role: true, tenant: true },
  });
  const payload: JwtUser = { sub: user.id, tid: user.tenantId, perms: user.role.permissions, owner: user.isOwner };
  return {
    payload,
    me: {
      user: { id: user.id, name: user.name, email: user.email, isOwner: user.isOwner, role: user.role.name },
      permissions: user.isOwner ? ["*"] : user.role.permissions,
      tenant: {
        id: user.tenant.id, name: user.tenant.name, slug: user.tenant.slug,
        businessType: user.tenant.businessType, phone: user.tenant.phone,
        address: user.tenant.address, receiptNote: user.tenant.receiptNote,
      },
    },
  };
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (req) => {
    const body = z.object({
      businessName: z.string().trim().min(2),
      businessType: z.enum(["RESTAURANT", "RETAIL"]).default("RESTAURANT"),
      name: z.string().trim().min(2),
      email: z.string().trim().toLowerCase().email(),
      password: z.string().min(6),
      starterData: z.boolean().default(true),
    }).parse(req.body);

    const slug = await uniqueSlug(slugify(body.businessName));
    const passwordHash = await bcrypt.hash(body.password, 10);
    const userId = await prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({ data: { name: body.businessName, slug, businessType: body.businessType } });
      const roles = await Promise.all(
        DEFAULT_ROLES.map((r) => tx.role.create({ data: { tenantId: tenant.id, name: r.name, permissions: r.permissions } })),
      );
      const user = await tx.user.create({
        data: { tenantId: tenant.id, roleId: roles[0].id, name: body.name, email: body.email, passwordHash, isOwner: true },
      });
      if (body.starterData) await seedStarterData(tx, tenant.id, body.businessType);
      return user.id;
    }, { timeout: 30_000 });
    const s = await sessionFor(userId);
    return { token: app.jwt.sign(s.payload, { expiresIn: "30d" }), ...s.me };
  });

  app.post("/auth/login", async (req) => {
    const body = z.object({
      email: z.string().trim().toLowerCase().email(),
      password: z.string().min(1),
      tenant: z.string().trim().toLowerCase().optional(),
    }).parse(req.body);

    const candidates = await prisma.user.findMany({
      where: { email: body.email, active: true, ...(body.tenant ? { tenant: { slug: body.tenant } } : {}) },
      include: { tenant: { select: { slug: true, name: true } } },
    });
    const matches = [];
    for (const u of candidates) if (await bcrypt.compare(body.password, u.passwordHash)) matches.push(u);
    if (!matches.length) throw new HttpError(401, "E-posta veya şifre hatalı");
    if (matches.length > 1) {
      // Aynı e-posta birden fazla firmada: kullanıcı firmayı seçsin.
      return { chooseTenant: matches.map((m) => ({ slug: m.tenant.slug, name: m.tenant.name })) };
    }
    const s = await sessionFor(matches[0].id);
    return { token: app.jwt.sign(s.payload, { expiresIn: "30d" }), ...s.me };
  });

  app.get("/auth/me", { preHandler: authenticate }, async (req) => {
    const s = await sessionFor(req.user.sub);
    // Yetkiler değişmiş olabilir: güncel token ver.
    return { token: app.jwt.sign(s.payload, { expiresIn: "30d" }), ...s.me };
  });
}
