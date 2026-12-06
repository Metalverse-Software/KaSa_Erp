import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MapPin, Moon, Phone, Sun } from "lucide-react";
import { api, imgUrl } from "../lib/api";
import { tl } from "../lib/format";
import { useTheme } from "../lib/theme";
import type { Category } from "../lib/types";
import { Empty, Spinner, cx } from "../components/ui";

type MenuData = {
  tenant: { name: string; slug: string; phone?: string | null; address?: string | null };
  categories: Category[];
  products: { id: string; name: string; description?: string | null; price: string; categoryId: string | null; imageVersion: number }[];
};

/** Müşterinin QR ile açtığı, oturumsuz, salt görüntüleme menüsü. */
export function MenuPage() {
  const { slug } = useParams();
  const [sp] = useSearchParams();
  const { dark, toggle } = useTheme();
  const { data, isLoading, error } = useQuery({ queryKey: ["menu", slug], queryFn: () => api<MenuData>(`/public/menu/${slug}`) });
  const [active, setActive] = useState<string>("");
  const refs = useRef<Record<string, HTMLElement | null>>({});

  const groups = useMemo(() => {
    if (!data) return [];
    const cats = [...data.categories, { id: "", name: "Diğer", color: "#78716c", sortOrder: 999 } as Category];
    return cats.map((c) => ({ c, items: data.products.filter((p) => (p.categoryId ?? "") === c.id) })).filter((g) => g.items.length);
  }, [data]);

  useEffect(() => {
    if (data) document.title = `${data.tenant.name} · Menü`;
  }, [data]);

  if (isLoading) return <Spinner />;
  if (error || !data) return <Empty title="Menü bulunamadı" />;

  return (
    <div className="min-h-full bg-surface-2">
      <header className="bg-gradient-to-br from-brand-500 to-brand-700 text-white px-5 pt-8 pb-6">
        <div className="max-w-2xl mx-auto">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-extrabold">{data.tenant.name}</h1>
              {sp.get("masa") && <p className="mt-1 text-white/80 font-medium">Masa {sp.get("masa")}</p>}
            </div>
            <button onClick={toggle} className="size-10 grid place-items-center rounded-xl bg-white/15">{dark ? <Sun className="size-5" /> : <Moon className="size-5" />}</button>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/80">
            {data.tenant.phone && <span className="flex items-center gap-1"><Phone className="size-4" />{data.tenant.phone}</span>}
            {data.tenant.address && <span className="flex items-center gap-1"><MapPin className="size-4" />{data.tenant.address}</span>}
          </div>
        </div>
      </header>
      <nav className="sticky top-0 z-10 bg-surface/90 backdrop-blur border-b border-line">
        <div className="max-w-2xl mx-auto flex gap-2 overflow-x-auto no-scrollbar px-4 py-3">
          {groups.map(({ c }) => (
            <button
              key={c.id}
              onClick={() => { setActive(c.id); refs.current[c.id]?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
              className={cx("h-10 px-4 rounded-full text-sm font-semibold whitespace-nowrap shrink-0", active === c.id ? "bg-ink text-surface" : "bg-surface-3")}
            >
              {c.icon} {c.name}
            </button>
          ))}
        </div>
      </nav>
      <main className="max-w-2xl mx-auto px-4 py-5 space-y-8">
        {groups.map(({ c, items }) => (
          <section key={c.id} ref={(el) => { refs.current[c.id] = el; }} className="scroll-mt-20">
            <h2 className="text-xl font-extrabold mb-3">{c.icon} {c.name}</h2>
            <div className="space-y-2.5">
              {items.map((p) => {
                const src = imgUrl(p.id, p.imageVersion);
                return (
                  <div key={p.id} className="card p-3 flex gap-3">
                    <div className="flex-1 min-w-0 py-1">
                      <p className="font-bold">{p.name}</p>
                      {p.description && <p className="text-sm text-ink-mute mt-0.5 line-clamp-2">{p.description}</p>}
                      <p className="font-extrabold text-brand-600 dark:text-brand-400 mt-2">{tl(p.price)}</p>
                    </div>
                    {src && <img src={src} alt="" loading="lazy" className="size-24 rounded-xl object-cover shrink-0" />}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        <p className="text-center text-xs text-ink-mute pt-4">KaSa ile hazırlandı</p>
      </main>
    </div>
  );
}
