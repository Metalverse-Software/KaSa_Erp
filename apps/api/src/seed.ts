/** Geliştirme için demo firma: demo@kasa.local / demo123 */
import bcrypt from "bcryptjs";
import { DEFAULT_ROLES } from "@kasa/shared";
import { prisma } from "./lib/db.js";
import { seedStarterData } from "./lib/starter.js";

const exists = await prisma.tenant.findUnique({ where: { slug: "demo-cafe" } });
if (exists) {
  console.log("Demo firma zaten var: demo-cafe");
} else {
  await prisma.$transaction(async (tx) => {
    const t = await tx.tenant.create({ data: { name: "Demo Cafe", slug: "demo-cafe", receiptNote: "Bizi tercih ettiğiniz için teşekkürler!" } });
    const roles = await Promise.all(DEFAULT_ROLES.map((r) => tx.role.create({ data: { tenantId: t.id, ...r } })));
    const hash = await bcrypt.hash("demo123", 10);
    await tx.user.create({ data: { tenantId: t.id, roleId: roles[0].id, name: "Demo Yönetici", email: "demo@kasa.local", passwordHash: hash, isOwner: true } });
    await tx.user.create({ data: { tenantId: t.id, roleId: roles[1].id, name: "Kasiyer Ayşe", email: "kasa@kasa.local", passwordHash: hash } });
    await tx.user.create({ data: { tenantId: t.id, roleId: roles[3].id, name: "Mutfak", email: "mutfak@kasa.local", passwordHash: hash } });
    await seedStarterData(tx, t.id, "RESTAURANT");
  }, { timeout: 30_000 });
  console.log("Demo firma oluşturuldu. Giriş: demo@kasa.local / demo123");
}
await prisma.$disconnect();
