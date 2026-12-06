import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Permission } from "@kasa/shared";
import { api, tokenStore } from "./api";
import type { Me } from "./types";

type Ctx = {
  me: Me | null;
  loading: boolean;
  setSession: (m: Me) => void;
  logout: () => void;
  refresh: () => Promise<void>;
  can: (...p: Permission[]) => boolean;
};
const AuthCtx = createContext<Ctx>(null!);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const setSession = useCallback((m: Me) => {
    tokenStore.set(m.token);
    setMe(m);
  }, []);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) return;
    try {
      setSession(await api<Me>("/auth/me"));
    } catch {
      tokenStore.clear();
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, [setSession]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const logout = () => {
    tokenStore.clear();
    setMe(null);
  };
  const can = (...p: Permission[]) => !!me && (me.permissions.includes("*") || p.some((x) => me.permissions.includes(x)));

  return <AuthCtx.Provider value={{ me, loading, setSession, logout, refresh, can }}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
