import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownToLine, ClipboardCheck, Factory, History, Search, Trash } from "lucide-react";
import { api } from "../lib/api";
import { dateTime, qty, tl } from "../lib/format";
import type { Product } from "../lib/types";
import { Badge, Button, Empty, Input, Modal, PageHeader, Segmented, Spinner, cx } from "../components/ui";
import { toast } from "../components/toast";

type Action = "PURCHASE" | "COUNT" | "WASTE" | "PRODUCE";
const ACTIONS: Record<Action, { label: string; icon: typeof Factory; hint: string }> = {
  PURCHASE: { label: "Stok girişi", icon: ArrowDownToLine, hint: "Satın alınan miktar. Alış fiyatı girersen ortalama maliyet güncellenir." },
  COUNT: { label: "Sayım", icon: ClipboardCheck, hint: "Raftaki gerçek miktarı gir; fark otomatik düzeltilir." },
  WASTE: { label: "Fire", icon: Trash, hint: "Bozulan, dökülen veya kullanılamayan miktar." },
  PRODUCE: { label: "Üretim", icon: Factory, hint: "Reçetedeki hammaddeler düşer, bu ürün stoğa girer." },
};
const MOVE_LABEL: Record<string, string> = {
  PURCHASE: "Giriş", SALE: "Satış", PRODUCTION_IN: "Üretim (+)", PRODUCTION_OUT: "Üretim (−)", ADJUST: "Sayım farkı", WASTE: "Fire",
};

type Move = { id: string; type: string; quantity: string; unitCost?: string | null; note?: string | null; createdAt: string; product: { name: string; unit: string } };

export function StockPage() {
  const [view, setView] = useState<"list" | "moves">("list");
  const [filter, setFilter] = useState<"all" | "low">("all");
  const [q, setQ] = useState("");
  const [act, setAct] = useState<{ p: Product; a: Action } | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["products", "all"], queryFn: () => api<Product[]>("/products") });
  const moves = useQuery({ queryKey: ["stock-moves"], queryFn: () => api<Move[]>("/stock/moves"), enabled: view === "moves" });

  const tracked = useMemo(() => (data ?? []).filter((p) => p.trackStock || (p.type === "SEMI" && !p.explodeRecipe)), [data]);
  const low = tracked.filter((p) => Number(p.stock) <= Number(p.minStock));
  const value = tracked.reduce((s, p) => s + Math.max(0, Number(p.stock)) * p.unitCost, 0);
  const list = tracked.filter((p) => (filter === "all" || Number(p.stock) <= Number(p.minStock)) && p.name.toLocaleLowerCase("tr-TR").includes(q.toLocaleLowerCase("tr-TR")));

  return (
    <>
      <PageHeader title="Stok" subtitle={`${tracked.length} kalem · stok değeri ${tl(value)}`} />
      {low.length > 0 && (
        <button onClick={() => { setView("list"); setFilter("low"); }} className="w-full mb-5 flex items-center gap-3 rounded-2xl bg-red-500/10 text-red-700 dark:text-red-300 px-4 py-3 text-left">
          <AlertTriangle className="size-5 shrink-0" />
          <span className="text-sm font-semibold">{low.length} kalem kritik seviyede: {low.slice(0, 4).map((p) => p.name).join(", ")}{low.length > 4 ? "…" : ""}</span>
        </button>
      )}
      <div className="flex flex-wrap gap-3 mb-5">
        <Segmented value={view} onChange={setView} options={[{ value: "list", label: "Stok durumu" }, { value: "moves", label: <span className="flex items-center gap-1.5"><History className="size-4" /> Hareketler</span> }]} />
        {view === "list" && (
          <>
            <Segmented value={filter} onChange={setFilter} options={[{ value: "all", label: "Tümü" }, { value: "low", label: "Kritik" }]} />
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
              <input className="input pl-9" placeholder="Ara" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </>
        )}
      </div>

      {view === "moves" ? (
        moves.isLoading ? <Spinner /> : !moves.data?.length ? <Empty title="Hareket yok" /> : (
          <div className="card divide-y divide-line">
            {moves.data.map((m) => (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{m.product.name}</p>
                  <p className="text-xs text-ink-mute">{dateTime(m.createdAt)}{m.note ? ` · ${m.note}` : ""}</p>
                </div>
                <Badge tone={Number(m.quantity) > 0 ? "green" : "red"}>{MOVE_LABEL[m.type]}</Badge>
                <span className={cx("w-28 text-right font-bold", Number(m.quantity) > 0 ? "text-emerald-600" : "text-red-600")}>
                  {Number(m.quantity) > 0 ? "+" : ""}{qty(m.quantity, m.product.unit)}
                </span>
              </div>
            ))}
          </div>
        )
      ) : isLoading ? <Spinner /> : !list.length ? <Empty title="Kayıt yok" /> : (
        <div className="card divide-y divide-line">
          {list.map((p) => {
            const isLow = Number(p.stock) <= Number(p.minStock);
            const pct = Number(p.minStock) > 0 ? Math.min(100, (Number(p.stock) / (Number(p.minStock) * 3)) * 100) : 100;
            return (
              <div key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                <div className="flex-1 min-w-[160px]">
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-xs text-ink-mute">{p.type === "RAW" ? "Hammadde" : p.type === "SEMI" ? "Yarı mamul" : "Satış ürünü"} · {tl(p.unitCost)}/{p.unit}</p>
                </div>
                <div className="w-40">
                  <p className={cx("font-bold text-right", isLow && "text-red-600")}>{qty(p.stock, p.unit)}</p>
                  <div className="h-1.5 rounded-full bg-surface-3 mt-1 overflow-hidden">
                    <div className={cx("h-full rounded-full", isLow ? "bg-red-500" : "bg-emerald-500")} style={{ width: `${Math.max(4, pct)}%` }} />
                  </div>
                </div>
                <div className="flex gap-1.5">
                  {(p.recipeCount ? (["PRODUCE", "COUNT", "WASTE"] as Action[]) : (["PURCHASE", "COUNT", "WASTE"] as Action[])).map((a) => {
                    const I = ACTIONS[a].icon;
                    return (
                      <Button key={a} size="sm" variant={a === "PURCHASE" || a === "PRODUCE" ? "primary" : "secondary"} onClick={() => setAct({ p, a })} icon={<I className="size-4" />}>
                        <span className="hidden sm:inline">{ACTIONS[a].label}</span>
                      </Button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {act && <StockAction p={act.p} action={act.a} onClose={() => setAct(null)} />}
    </>
  );
}

function StockAction({ p, action, onClose }: { p: Product; action: Action; onClose: () => void }) {
  const qc = useQueryClient();
  const [amount, setAmount] = useState(action === "COUNT" ? String(Number(p.stock)) : "");
  const [cost, setCost] = useState("");
  const [note, setNote] = useState("");
  const n = (s: string) => Number(s.replace(",", "."));
  const m = useMutation({
    mutationFn: () =>
      action === "PRODUCE"
        ? api("/stock/produce", { body: { productId: p.id, quantity: n(amount), note: note || undefined } })
        : api("/stock/moves", { body: { productId: p.id, type: action, quantity: n(amount), unitCost: cost ? n(cost) : undefined, note: note || undefined } }),
    onSuccess: () => {
      toast.ok("Stok güncellendi");
      qc.invalidateQueries({ queryKey: ["products"] });
      qc.invalidateQueries({ queryKey: ["stock-moves"] });
      onClose();
    },
    onError: toast.err,
  });
  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={`${ACTIONS[action].label}: ${p.name}`}
      footer={<Button loading={m.isPending} disabled={!amount || isNaN(n(amount))} onClick={() => m.mutate()}>Kaydet</Button>}
    >
      <div className="space-y-4">
        <p className="text-sm text-ink-mute">{ACTIONS[action].hint}</p>
        <p className="text-sm">Mevcut: <b>{qty(p.stock, p.unit)}</b></p>
        <Input label={`${action === "COUNT" ? "Sayılan miktar" : "Miktar"} (${p.unit})`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        {action === "PURCHASE" && <Input label={`Alış fiyatı (₺ / ${p.unit}, isteğe bağlı)`} inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />}
        <Input label="Not" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  );
}
