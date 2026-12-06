import type { FastifyInstance } from "fastify";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { ALL_PERMISSIONS, PERMISSIONS } from "@kasa/shared";
import { prisma } from "../lib/db.js";
import { authenticate, can, tid } from "../lib/auth.js";
import { badRequest, notFound } from "../lib/errors.js";

export async function userRoutes(app: FastifyInstance) {
  app.get("/permissions", { preHandler: authenticate }, async () => PERMISSIONS);

  // ---- Roller
  app.get("/roles", { preHandler: can("users.manage") }, async (req) =>
    prisma.role.findMany({ where: { tenantId: tid(req) }, include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
  );
  const roleBody = z.object({
    name: z.string().trim().min(1),
    permissions: z.array(z.enum(ALL_PERMISSIONS as [string, ...string[]])),
  });
  app.post("/roles", { preHandler: can("users.manage") }, async (req) =>
    prisma.role.create({ data: { ...roleBody.parse(req.body), tenantId: tid(req) } }),
  );
  app.put<{ Params: { id: string } }>("/roles/:id", { preHandler: can("users.manage") }, async (req) => {
    const r = await prisma.role.updateMany({ where: { id: req.params.id, tenantId: tid(req) }, data: roleBody.parse(req.body) });
    if (!r.count) throw notFound("Rol");
    return { ok: true };
  });
  app.delete<{ Params: { id: string } }>("/roles/:id", { preHandler: can("users.manage") }, async (req) => {
    const n = await prisma.user.count({ where: { roleId: req.params.id, tenantId: tid(req) } });
    if (n) throw badRequest("Bu role atanmış kullanıcılar var");
    await prisma.role.deleteMany({ where: { id: req.params.id, tenantId: tid(req) } });
    return { ok: true };
  });

  // ---- Kullanıcılar
  app.get("/users", { preHandler: can("users.manage") }, async (req) =>
    prisma.user.findMany({
      where: { tenantId: tid(req) },
      select: { id: true, name: true, email: true, isOwner: true, active: true, roleId: true, role: { select: { name: true } }, createdAt: true },
      orderBy: { name: "asc" },
    }),
  );

  const userBody = z.object({
    name: z.string().trim().min(2),
    email: z.string().trim().toLowerCase().email(),
    roleId: z.string(),
    password: z.string().min(6).optional(),
    active: z.boolean().default(true),
  });

  app.post("/users", { preHandler: can("users.manage") }, async (req) => {
    const b = userBody.parse(req.body);
    if (!b.password) throw badRequest("Şifre gerekli");
    const role = await prisma.role.findFirst({ where: { id: b.roleId, tenantId: tid(req) } });
    if (!role) throw notFound("Rol");
    const dup = await prisma.user.findFirst({ where: { tenantId: tid(req), email: b.email } });
    if (dup) throw badRequest("Bu e-posta zaten kayıtlı");
    const { password, ...rest } = b;
    const u = await prisma.user.create({ data: { ...rest, tenantId: tid(req), passwordHash: await bcrypt.hash(password, 10) } });
    return { id: u.id };
  });

  app.put<{ Params: { id: string } }>("/users/:id", { preHandler: can("users.manage") }, async (req) => {
    const b = userBody.partial().parse(req.body);
    const u = await prisma.user.findFirst({ where: { id: req.params.id, tenantId: tid(req) } });
    if (!u) throw notFound("Kullanıcı");
    if (b.roleId) {
      const role = await prisma.role.findFirst({ where: { id: b.roleId, tenantId: tid(req) } });
      if (!role) throw notFound("Rol");
    }
    if (u.isOwner && b.active === false) throw badRequest("Firma sahibi pasife alınamaz");
    const { password, ...rest } = b;
    await prisma.user.update({
      where: { id: u.id },
      data: { ...rest, ...(u.isOwner ? { roleId: undefined } : {}), ...(password ? { passwordHash: await bcrypt.hash(password, 10) } : {}) },
    });
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>("/users/:id", { preHandler: can("users.manage") }, async (req) => {
    const u = await prisma.user.findFirst({ where: { id: req.params.id, tenantId: tid(req) } });
    if (!u) throw notFound("Kullanıcı");
    if (u.isOwner) throw badRequest("Firma sahibi silinemez");
    await prisma.user.update({ where: { id: u.id }, data: { active: false } });
    return { ok: true };
  });

  // ---- Firma ayarları
  app.put("/tenant", { preHandler: can("settings.manage") }, async (req) => {
    const b = z.object({
      name: z.string().trim().min(2),
      businessType: z.enum(["RESTAURANT", "RETAIL"]),
      phone: z.string().nullish(),
      address: z.string().nullish(),
      receiptNote: z.string().nullish(),
    }).partial().parse(req.body);
    await prisma.tenant.update({ where: { id: tid(req) }, data: b });
    return { ok: true };
  });
}
