import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { env } from "./lib/env.js";
import { HttpError } from "./lib/errors.js";
import { authRoutes } from "./routes/auth.js";
import { catalogRoutes } from "./routes/catalog.js";
import { stockRoutes } from "./routes/stock.js";
import { tableRoutes } from "./routes/tables.js";
import { orderRoutes } from "./routes/orders.js";
import { financeRoutes } from "./routes/finance.js";
import { userRoutes } from "./routes/users.js";
import { publicRoutes } from "./routes/public.js";

export async function buildApp(opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 3 * 1024 * 1024 });
  await app.register(cors, { origin: env.corsOrigin });
  await app.register(jwt, { secret: env.jwtSecret });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: "Geçersiz veri", details: err.flatten() });
    }
    if (err instanceof HttpError) return reply.status(err.statusCode).send({ error: err.message });
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return reply.status(409).send({ error: "Bu kayıt zaten var" });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500) return reply.status(status).send({ error: (err as Error).message });
    app.log.error(err);
    return reply.status(500).send({ error: "Sunucu hatası" });
  });

  app.get("/api/health", async () => ({ ok: true }));
  await app.register(
    async (api) => {
      for (const r of [authRoutes, catalogRoutes, stockRoutes, tableRoutes, orderRoutes, financeRoutes, userRoutes, publicRoutes]) {
        await api.register(r);
      }
    },
    { prefix: "/api" },
  );
  return app;
}
