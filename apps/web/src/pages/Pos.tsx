import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeftRight, CheckCircle2, ChefHat, Minus, Percent, Plus, Printer, Search, ShoppingBag, StickyNote, Trash2, X, LayoutGrid,
} from "lucide-react";
import { ITEM_STATUS, type PaymentMethod } from "@kasa/shared";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { tl } from "../lib/format";
import { printReceipt } from "../lib/receipt";
import type { Category, Order, Product, Table, Area } from "../lib/types";
import { Badge, Button, Empty, Modal, Spinner, cx } from "../components/ui";
import { ProductTile } from "../components/ProductTile";
import { PaymentModal } from "../components/PaymentModal";
import { toast } from "../components/toast";

type Draft = { key: string; productId: string; name: string; price: number; quantity: number; note?: string };

export function PosPage() {
  const [params, setParams] = useSearchParams();
  const tableId = params.get("masa");
  const nav = useNavigate();
  const qc = useQueryClient();
  const { me, can } = useAuth();

  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [noteFor, setNoteFor] = useState<Draft | null>(null);
  const [done, setDone] = useState<Order | null>(null);
  const [quickOrderId, setQuickOrderId] = useState<string | null>(null);
  const [change, setChange] = useState(0);

  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories") });
  const products = useQuery({ queryKey: ["products", "SALE"], queryFn: () => api<Product[]>("/products?type=SALE") });
  const tables = useQuery({ queryKey: ["tables"], queryFn: () => api<{ areas: Area[]; tables: Table[] }>("/tables"), enabled: me?.tenant.businessType !== "RETAIL" });
  const table = tables.data?.tables.find((t) => t.id === tableId);
  const orderId = table?.openOrder?.id ?? quickOrderId;
  const order = useQuery({ queryKey: ["order", orderId], queryFn: () => api<Order>(`/orders/${orderId}`), enabled: !!orderId });

  const catMap = useMemo(() => new Map((categories.data ?? []).map((c) => [c.id, c])), [categories.data]);
  const visible = useMemo(() => {
    const term = q.trim().toLocaleLowerCase("tr-TR");
    return (products.data ?? []).filter(
      (p) => p.active && (cat === "all" || p.categoryId === cat) && (!term || p.name.toLocaleLowerCase("tr-TR").includes(term) || p.barcode === term),
    );
  }, [products.data, cat, q]);

  const serverItems = (order.data?.status === "OPEN" ? order.data.items : []).filter((i) => i.status !== "CANCELLED");
  const paid = (order.data?.payments ?? []).reduce((s, p) => s + Number(p.amount), 0);
  const draftTotal = drafts.reduce((s, d) => s + d.price * d.quantity, 0);
  const orderTotal = order.data?.status === "OPEN" ? Number(order.data.total) : 0;
  const total = orderTotal + draftTotal;
  const remaining = Math.round((total - paid) * 100) / 100;
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    drafts.forEach((d) => m.set(d.productId, (m.get(d.productId) ?? 0) + d.quantity));
    serverItems.forEach((i) => m.set(i.productId, (m.get(i.productId) ?? 0) + Number(i.quantity)));
    return m;
  }, [drafts, serverItems]);
  const itemCount = [...counts.values()].reduce((a, b) => a + b, 0);

  function add(p: Product) {
    setDrafts((ds) => {
      const i = ds.findIndex((d) => d.productId === p.id && !d.note);
      if (i >= 0) return ds.map((d, j) => (j === i ? { ...d, quantity: d.quantity + 1 } : d));
      return [...ds, { key: crypto.randomUUID(), productId: p.id, name: p.name, price: Number(p.price), quantity: 1 }];
    });
    navigator.vibrate?.(8);
  }
  const changeDraft = (key: string, delta: number) =>
    setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, quantity: d.quantity + delta } : d)).filter((d) => d.quantity > 0));

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["order"] });
    qc.invalidateQueries({ queryKey: ["tables"] });
  };

  /** Taslak kalemleri sunucuya gönderir; sipariş yoksa açar. */
  async function flush(): Promise<Order | null> {
    const items = drafts.map((d) => ({ productId: d.productId, quantity: d.quantity, note: d.note }));
    let o: Order | null = order.data?.status === "OPEN" ? order.data : null;
    if (o && items.length) o = await api<Order>(`/orders/${o.id}/items`, { body: items });
    else if (!o && (items.length || tableId)) {
      o = await api<Order>("/orders", { body: { tableId, items } });
      if (!tableId) setQuickOrderId(o.id);
    }
    setDrafts([]);
    if (o) qc.setQueryData(["order", o.id], o);
    refresh();
    return o;
  }

  const send = useMutation({
    mutationFn: flush,
    onSuccess: () => {
      toast.ok(tableId ? "Siparişe eklendi" : "Kaydedildi");
      if (tableId) nav("/masalar");
    },
    onError: toast.err,
  });

  const pay = useMutation({
    mutationFn: async ({ method, amount }: { method: PaymentMethod; amount: number }) => {
      const o = await flush();
      if (!o) throw new Error("Sepet boş");
      return api<Order>(`/orders/${o.id}/pay`, { body: { payments: [{ method, amount }] } });
    },
    onSuccess: (o, vars) => {
      qc.setQueryData(["order", o.id], o);
      refresh();
      qc.invalidateQueries({ queryKey: ["products"] });
      setChange(vars.method === "CASH" ? Math.max(0, Math.round((vars.amount - remaining) * 100) / 100) : 0);
      if (o.status === "PAID") {
        setPayOpen(false);
        setCartOpen(false);
        setDone(o);
      } else toast.ok("Ödeme alındı, kalan tutar hesapta");
    },
    onError: toast.err,
  });

  const itemQty = useMutation({
    mutationFn: ({ id, quantity }: { id: string; quantity: number }) => api<Order>(`/orders/${orderId}/items/${id}`, { method: "PATCH", body: { quantity } }),
    onSuccess: (o) => {
      qc.setQueryData(["order", o.id], o);
      refresh();
    },
    onError: toast.err,
  });

  function reset() {
    setDone(null);
    setDrafts([]);
    setQuickOrderId(null);
    if (tableId) nav("/masalar");
  }

  const cart = (
    <div className="flex flex-col h-full w-full">
      <div className="h-16 shrink-0 px-4 flex items-center justify-between border-b border-line">
        <div className="min-w-0">
          <p className="font-bold text-lg leading-tight truncate">{table ? `Masa ${table.name}` : "Hızlı satış"}</p>
          <p className="text-xs text-ink-mute">{order.data ? `Fiş #${order.data.no}` : "Yeni sipariş"} · {itemCount} ürün</p>
        </div>
        <div className="flex gap-1">
          {table && order.data && (
            <button onClick={() => setMoveOpen(true)} className="size-10 grid place-items-center rounded-xl hover:bg-surface-3" title="Masa taşı / birleştir">
              <ArrowLeftRight className="size-5" />
            </button>
          )}
          {tableId && (
            <button onClick={() => setParams({})} className="size-10 grid place-items-center rounded-xl hover:bg-surface-3" title="Masadan çık">
              <X className="size-5" />
            </button>
          )}
          <button onClick={() => setCartOpen(false)} className="lg:hidden size-10 grid place-items-center rounded-xl hover:bg-surface-3">
            <X className="size-5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scroll-thin px-2 py-2">
        {!serverItems.length && !drafts.length && (
          <Empty icon={<ShoppingBag className="size-6" />} title="Sepet boş" text="Ürünlere dokunarak ekle." />
        )}
        {serverItems.map((i) => (
          <div key={i.id} className="flex items-center gap-2 px-2 py-2.5 rounded-xl">
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm truncate">{i.name}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs text-ink-mute">{tl(i.unitPrice)}</span>
                <Badge tone={i.status === "READY" ? "green" : i.status === "PREPARING" ? "amber" : i.status === "SERVED" ? "neutral" : "blue"}>
                  {ITEM_STATUS[i.status as keyof typeof ITEM_STATUS]}
                </Badge>
              </div>
              {i.note && <p className="text-xs text-brand-600 mt-0.5">{i.note}</p>}
            </div>
            <QtyControl
              value={Number(i.quantity)}
              onMinus={() => itemQty.mutate({ id: i.id, quantity: Number(i.quantity) - 1 })}
              onPlus={() => itemQty.mutate({ id: i.id, quantity: Number(i.quantity) + 1 })}
            />
            <span className="w-20 text-right font-bold text-sm">{tl(Number(i.unitPrice) * Number(i.quantity))}</span>
          </div>
        ))}
        {!!drafts.length && !!serverItems.length && (
          <p className="px-2 pt-3 pb-1 text-xs font-bold uppercase tracking-wider text-brand-600">Yeni eklenenler</p>
        )}
        {drafts.map((d) => (
          <div key={d.key} className="flex items-center gap-2 px-2 py-2.5 rounded-xl bg-brand-500/5">
            <button className="flex-1 min-w-0 text-left" onClick={() => setNoteFor(d)}>
              <p className="font-semibold text-sm truncate">{d.name}</p>
              <p className="text-xs text-ink-mute flex items-center gap-1">
                {tl(d.price)} {d.note ? <span className="text-brand-600">· {d.note}</span> : <StickyNote className="size-3" />}
              </p>
            </button>
            <QtyControl value={d.quantity} onMinus={() => changeDraft(d.key, -1)} onPlus={() => changeDraft(d.key, 1)} />
            <span className="w-20 text-right font-bold text-sm">{tl(d.price * d.quantity)}</span>
          </div>
        ))}
      </div>

      <div className="shrink-0 border-t border-line p-4 space-y-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {Number(order.data?.discount ?? 0) > 0 && (
          <div className="flex justify-between text-sm text-ink-mute"><span>İndirim</span><span>-{tl(order.data!.discount)}</span></div>
        )}
        {paid > 0 && <div className="flex justify-between text-sm text-ink-mute"><span>Ödenen</span><span>{tl(paid)}</span></div>}
        <div className="flex justify-between items-baseline">
          <span className="font-semibold text-ink-soft">{paid > 0 ? "Kalan" : "Toplam"}</span>
          <span className="text-3xl font-extrabold tracking-tight">{tl(remaining)}</span>
        </div>
        <div className="flex gap-2">
          {can("pos.discount") && (
            <Button variant="secondary" size="lg" className="px-4" disabled={!itemCount} onClick={() => setDiscountOpen(true)} title="İndirim">
              <Percent className="size-5" />
            </Button>
          )}
          {!tableId && drafts.length > 0 && (
            <Button variant="secondary" size="lg" className="px-4" onClick={() => setDrafts([])} title="Temizle">
              <Trash2 className="size-5" />
            </Button>
          )}
          {tableId && (
            <Button variant="secondary" size="lg" className="flex-1" disabled={!drafts.length} loading={send.isPending} onClick={() => send.mutate()} icon={<ChefHat className="size-5" />}>
              Gönder
            </Button>
          )}
          <Button size="lg" className="flex-1" variant="success" disabled={remaining <= 0} onClick={() => setPayOpen(true)}>
            Öde
          </Button>
        </div>
      </div>
    </div>
  );

  if (products.isLoading) return <Spinner />;

  return (
    <div className="h-full flex">
      <section className="flex-1 min-w-0 flex flex-col">
        <div className="shrink-0 p-3 sm:p-4 space-y-3 bg-surface-2">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="size-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ürün ara veya barkod okut" className="input h-12 pl-11 text-base" />
            </div>
            {me?.tenant.businessType !== "RETAIL" && (
              <Button variant="secondary" size="lg" onClick={() => nav("/masalar")} icon={<LayoutGrid className="size-5" />} className="hidden sm:inline-flex">
                {table ? table.name : "Masalar"}
              </Button>
            )}
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0">
            <CatChip active={cat === "all"} onClick={() => setCat("all")} label="Tümü" />
            {categories.data?.map((c) => (
              <CatChip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)} label={c.name} icon={c.icon} color={c.color} />
            ))}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto scroll-thin px-3 sm:px-4 pb-28 lg:pb-6">
          {visible.length ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-2.5 sm:gap-3">
              {visible.map((p) => (
                <ProductTile key={p.id} p={p} cat={p.categoryId ? catMap.get(p.categoryId) : undefined} count={counts.get(p.id)} onClick={() => add(p)} />
              ))}
            </div>
          ) : (
            <Empty icon={<Search className="size-6" />} title="Ürün bulunamadı" text="Ürün eklemek için Ürün & Reçete sayfasını kullan." />
          )}
        </div>
      </section>

      {/* Masaüstü / yatay tablet: sağ panel */}
      <aside className="hidden lg:flex w-[400px] shrink-0 bg-surface border-l border-line">{cart}</aside>

      {/* Telefon / dikey tablet: alt çubuk + açılır sepet */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] z-30">
        <button
          onClick={() => setCartOpen(true)}
          className="w-full h-16 rounded-2xl bg-brand-500 text-white shadow-xl shadow-brand-500/30 flex items-center justify-between px-5 active:scale-[.98] transition"
        >
          <span className="flex items-center gap-3 font-semibold">
            <span className="size-8 rounded-full bg-white/20 grid place-items-center text-sm font-bold">{itemCount}</span>
            {table ? `Masa ${table.name}` : "Sepeti gör"}
          </span>
          <span className="text-xl font-extrabold">{tl(remaining)}</span>
        </button>
      </div>
      {cartOpen && (
        <div className="lg:hidden fixed inset-0 z-40">
          <div className="absolute inset-0 bg-black/40" onClick={() => setCartOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 top-12 bg-surface rounded-t-2xl overflow-hidden animate-pop">{cart}</div>
        </div>
      )}

      <PaymentModal open={payOpen} onClose={() => setPayOpen(false)} remaining={remaining} busy={pay.isPending} onPay={(method, amount) => pay.mutate({ method, amount })} />

      <DiscountModal
        open={discountOpen}
        onClose={() => setDiscountOpen(false)}
        onApply={async (body) => {
          try {
            const o = await flush();
            if (!o) return;
            const r = await api<Order>(`/orders/${o.id}/discount`, { body });
            qc.setQueryData(["order", r.id], r);
            setDiscountOpen(false);
          } catch (e) {
            toast.err(e);
          }
        }}
      />

      <Modal open={!!noteFor} onClose={() => setNoteFor(null)} title={noteFor?.name} size="sm">
        <NoteEditor
          initial={noteFor?.note ?? ""}
          onSave={(note) => {
            setDrafts((ds) => ds.map((d) => (d.key === noteFor?.key ? { ...d, note: note || undefined } : d)));
            setNoteFor(null);
          }}
        />
      </Modal>

      {moveOpen && order.data && (
        <MoveTableModal
          tables={tables.data?.tables ?? []}
          currentId={tableId}
          onClose={() => setMoveOpen(false)}
          onPick={async (t) => {
            try {
              await api(`/orders/${order.data!.id}/move`, { body: { tableId: t.id } });
              toast.ok(t.openOrder ? `Masa ${t.name} ile birleştirildi` : `Masa ${t.name}'e taşındı`);
              setMoveOpen(false);
              refresh();
              setParams({ masa: t.id });
            } catch (e) {
              toast.err(e);
            }
          }}
        />
      )}

      <Modal open={!!done} onClose={reset} size="sm">
        {done && (
          <div className="text-center py-4">
            <div className="size-20 mx-auto rounded-full bg-emerald-500/15 grid place-items-center mb-4">
              <CheckCircle2 className="size-10 text-emerald-600" />
            </div>
            <p className="text-2xl font-extrabold">Ödeme tamamlandı</p>
            <p className="text-ink-mute mt-1">Fiş #{done.no} · {tl(done.total)}</p>
            {change > 0 && (
              <div className="mt-4 rounded-2xl bg-emerald-500/10 p-3">
                <p className="text-sm text-ink-mute">Para üstü</p>
                <p className="text-3xl font-extrabold text-emerald-600">{tl(change)}</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 mt-6">
              <Button variant="secondary" size="lg" icon={<Printer className="size-5" />} onClick={() => me && printReceipt(done, me.tenant)}>
                Fiş yazdır
              </Button>
              <Button size="lg" onClick={reset}>Yeni satış</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function CatChip({ active, onClick, label, icon, color }: { active: boolean; onClick: () => void; label: string; icon?: string | null; color?: string }) {
  return (
    <button
      onClick={onClick}
      className={cx(
        "h-11 px-4 rounded-xl font-semibold text-sm whitespace-nowrap flex items-center gap-2 border transition shrink-0",
        active ? "bg-ink text-surface border-ink" : "bg-surface border-line text-ink-soft hover:border-ink-mute",
      )}
    >
      {icon ? <span className="text-base">{icon}</span> : color ? <span className="size-2.5 rounded-full" style={{ background: color }} /> : null}
      {label}
    </button>
  );
}

function QtyControl({ value, onMinus, onPlus }: { value: number; onMinus: () => void; onPlus: () => void }) {
  return (
    <div className="flex items-center rounded-xl bg-surface-3 shrink-0">
      <button onClick={onMinus} className="size-9 grid place-items-center rounded-xl active:bg-line"><Minus className="size-4" /></button>
      <span className="w-7 text-center font-bold text-sm">{value}</span>
      <button onClick={onPlus} className="size-9 grid place-items-center rounded-xl active:bg-line"><Plus className="size-4" /></button>
    </div>
  );
}

function NoteEditor({ initial, onSave }: { initial: string; onSave: (n: string) => void }) {
  const [v, setV] = useState(initial);
  const presets = ["Az şekerli", "Şekersiz", "Acısız", "Bol soslu", "Paket", "Az pişmiş", "İyi pişmiş"];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <button key={p} onClick={() => setV((x) => (x ? `${x}, ${p}` : p))} className="h-9 px-3 rounded-xl bg-surface-3 text-sm font-medium">{p}</button>
        ))}
      </div>
      <textarea value={v} onChange={(e) => setV(e.target.value)} className="input h-24 py-2" placeholder="Mutfak notu" />
      <Button className="w-full" onClick={() => onSave(v.trim())}>Kaydet</Button>
    </div>
  );
}

function DiscountModal({ open, onClose, onApply }: { open: boolean; onClose: () => void; onApply: (b: { percent?: number; amount?: number }) => void }) {
  const [mode, setMode] = useState<"percent" | "amount">("percent");
  const [v, setV] = useState("");
  return (
    <Modal open={open} onClose={onClose} title="İndirim" size="sm">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2">
          {(["percent", "amount"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={cx("h-11 rounded-xl border-2 font-semibold", mode === m ? "border-brand-500 bg-brand-500/10" : "border-line")}>
              {m === "percent" ? "Yüzde (%)" : "Tutar (₺)"}
            </button>
          ))}
        </div>
        {mode === "percent" && (
          <div className="grid grid-cols-4 gap-2">
            {[5, 10, 15, 20].map((p) => (
              <button key={p} onClick={() => setV(String(p))} className="h-11 rounded-xl bg-surface-3 font-bold">%{p}</button>
            ))}
          </div>
        )}
        <input className="input h-14 text-2xl font-bold text-center" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} placeholder="0" />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => onApply({ amount: 0 })}>Kaldır</Button>
          <Button onClick={() => onApply(mode === "percent" ? { percent: Number(v) } : { amount: Number(v.replace(",", ".")) })}>Uygula</Button>
        </div>
      </div>
    </Modal>
  );
}

function MoveTableModal({ tables, currentId, onClose, onPick }: { tables: Table[]; currentId: string | null; onClose: () => void; onPick: (t: Table) => void }) {
  return (
    <Modal open onClose={onClose} title="Masa taşı veya birleştir" size="lg">
      <p className="text-sm text-ink-mute mb-4">Dolu bir masa seçersen hesaplar birleştirilir.</p>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
        {tables.filter((t) => t.id !== currentId).map((t) => (
          <button key={t.id} onClick={() => onPick(t)} className={cx("h-16 rounded-xl font-bold border-2", t.openOrder ? "border-brand-500 bg-brand-500/10" : "border-line")}>
            {t.name}
          </button>
        ))}
      </div>
    </Modal>
  );
}
