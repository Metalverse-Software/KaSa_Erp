import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useState, type ComponentType } from "react";
import {
  BarChart3, ChefHat, LayoutGrid, LogOut, Menu, Moon, Package, Receipt, Settings, ShoppingCart, Sun, Users, Warehouse, X,
} from "lucide-react";
import type { Permission } from "@kasa/shared";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import { cx } from "./ui";

type NavItem = { to: string; label: string; icon: ComponentType<{ className?: string }>; perm: Permission[]; restaurantOnly?: boolean };
export const NAV: NavItem[] = [
  { to: "/kasa", label: "Kasa", icon: ShoppingCart, perm: ["pos.sell"] },
  { to: "/masalar", label: "Masalar", icon: LayoutGrid, perm: ["pos.sell"], restaurantOnly: true },
  { to: "/mutfak", label: "Mutfak", icon: ChefHat, perm: ["kitchen.view"], restaurantOnly: true },
  { to: "/siparisler", label: "Satışlar", icon: Receipt, perm: ["pos.sell", "finance.view"] },
  { to: "/urunler", label: "Ürün & Reçete", icon: Package, perm: ["products.manage"] },
  { to: "/stok", label: "Stok", icon: Warehouse, perm: ["stock.manage"] },
  { to: "/finans", label: "Gelir & Gider", icon: BarChart3, perm: ["finance.view", "finance.manage"] },
  { to: "/kullanicilar", label: "Kullanıcılar", icon: Users, perm: ["users.manage"] },
  { to: "/ayarlar", label: "Ayarlar", icon: Settings, perm: [] },
];

export function useNav() {
  const { me, can } = useAuth();
  return NAV.filter((n) => (!n.perm.length || can(...n.perm)) && !(n.restaurantOnly && me?.tenant.businessType === "RETAIL"));
}

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cx("flex items-center gap-2.5", className)}>
      <img src="/favicon.svg" className="size-9" alt="" />
      <span className="text-xl font-extrabold tracking-tight">
        Ka<span className="text-brand-500">Sa</span>
      </span>
    </div>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const items = useNav();
  return (
    <nav className="flex flex-col gap-1">
      {items.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cx(
              "flex items-center gap-3 h-12 px-3.5 rounded-xl font-semibold text-[15px] transition",
              isActive ? "bg-brand-500 text-white shadow-sm shadow-brand-500/30" : "text-ink-soft hover:bg-surface-3",
            )
          }
        >
          <Icon className="size-5" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function UserBox() {
  const { me, logout } = useAuth();
  const { dark, toggle } = useTheme();
  return (
    <div className="border-t border-line pt-3 mt-3 space-y-2">
      <button onClick={toggle} className="flex items-center gap-3 h-11 px-3.5 rounded-xl w-full text-ink-soft hover:bg-surface-3 font-medium text-sm">
        {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
        {dark ? "Gündüz modu" : "Gece modu"}
      </button>
      <div className="flex items-center gap-3 px-2">
        <div className="size-10 rounded-full bg-brand-500/15 text-brand-600 dark:text-brand-300 grid place-items-center font-bold">
          {me?.user.name.slice(0, 1).toLocaleUpperCase("tr-TR")}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold truncate">{me?.user.name}</p>
          <p className="text-xs text-ink-mute truncate">{me?.user.role} · {me?.tenant.name}</p>
        </div>
        <button onClick={logout} className="size-10 grid place-items-center rounded-xl hover:bg-surface-3 text-ink-mute" title="Çıkış">
          <LogOut className="size-5" />
        </button>
      </div>
    </div>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const full = loc.pathname.startsWith("/kasa") || loc.pathname.startsWith("/mutfak");
  const items = useNav();
  const current = items.find((i) => loc.pathname.startsWith(i.to));

  return (
    <div className="h-full flex">
      {/* Masaüstü / tablet yatay: yan menü */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-surface border-r border-line p-4">
        <Logo className="px-2 mb-6 mt-1" />
        <div className="flex-1 overflow-y-auto no-scrollbar">
          <NavList />
        </div>
        <UserBox />
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobil / tablet dikey: üst bar */}
        <header className="lg:hidden h-14 shrink-0 flex items-center gap-2 px-3 bg-surface border-b border-line pt-[env(safe-area-inset-top)]">
          <button onClick={() => setOpen(true)} className="size-10 grid place-items-center rounded-xl hover:bg-surface-3" aria-label="Menü">
            <Menu className="size-6" />
          </button>
          <span className="font-bold text-lg">{current?.label ?? "KaSa"}</span>
        </header>
        <main className={cx("flex-1 min-h-0", full ? "overflow-hidden" : "overflow-y-auto scroll-thin")}>
          {full ? <Outlet /> : (
            <div className="max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 pb-24">
              <Outlet />
            </div>
          )}
        </main>
      </div>

      {open && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-[82vw] max-w-xs bg-surface p-4 flex flex-col animate-pop">
            <div className="flex items-center justify-between mb-5">
              <Logo className="px-2" />
              <button onClick={() => setOpen(false)} className="size-10 grid place-items-center rounded-xl hover:bg-surface-3">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavList onNavigate={() => setOpen(false)} />
            </div>
            <UserBox />
          </aside>
        </div>
      )}
    </div>
  );
}
