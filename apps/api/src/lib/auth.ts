import type { FastifyReply, FastifyRequest } from "fastify";
import type { Permission } from "@kasa/shared";
import { HttpError } from "./errors.js";

export type JwtUser = { sub: string; tid: string; perms: string[]; owner: boolean };

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: JwtUser;
    user: JwtUser;
  }
}

export async function authenticate(req: FastifyRequest) {
  try {
    await req.jwtVerify();
  } catch {
    throw new HttpError(401, "Oturum geçersiz, lütfen tekrar giriş yapın");
  }
}

/** Route seviyesinde yetki kontrolü. Birden fazla yetki verilirse herhangi biri yeterli. */
export function can(...perms: Permission[]) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    await authenticate(req);
    if (req.user.owner) return;
    if (perms.length && !perms.some((p) => req.user.perms.includes(p))) {
      throw new HttpError(403, "Bu işlem için yetkiniz yok");
    }
  };
}

export const tid = (req: FastifyRequest) => req.user.tid;
