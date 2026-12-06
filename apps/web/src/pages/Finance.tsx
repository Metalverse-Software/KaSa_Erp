import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, CreditCard, Plus, Receipt, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { dateTime, tl } from "../lib/format";
import { Badge, Button, Empty, Input, Modal, PageHeader, Segmented, Select, Spinner, cx } from "../components/ui";
import { toast } from "../components/toast";

type Summary = {
  sales: number; orderCount: number; avgTicket: number; discount: number; byMethod: Record<string, number>;
  otherIncome: number; expense: number; costOfGoods: number; grossProfit: number; net: number;
  expenseByCategory: { category: string; amount: number }[]; topItems: { name: string; qty: number; revenue: number }[];
  daily: { day: string; total: number }[];
};
type Tx = { id: string; type: "INCOME" | "EXPENSE"; category: string; amount: string; note?: string | null; date: string };
type Range = "today" | "yesterday" | "7d" | "month";

function rangeOf(r: Range) {
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (r === "today") return { from: start, to: now };
  if (r === "yesterday") {
    const f = new Date(start); f.setDate(f.getDate() - 1);
    return { from: f, to: new Date(start.getTime() - 1) };
  }
  if (r === "7d") { const f = new Date(start); f.setDate(f.getDate() - 6); return { from: f, to: now }; }
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now };
}

export function FinancePage() {
  const { can } = useAuth();
  const qc = useQueryClient();
  const [range, setRange] = useState<Range>("today");
  const [add, setAdd] = useState<"INCOME" | "EXPENSE" | null>(null);
  const { from, to } = useMemo(() => rangeOf(range), [range]);
  const qs = `from=${from.toISOString()}&to=${to.toISOString()}`;
  const summary = useQuery({ queryKey: ["summary", range], queryFn: () => api<Summary>(`/reports/summary?${qs}`), enabled: can("finance.view") });
  const txs = useQuery({ queryKey: ["txs", range], queryFn: () => api<Tx[]>(`/finance/transactions?${qs}`) });
  const del = useMutation({
    mutationFn: (id: string) => api(`/finance/transactions/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries(),
  });
  const s = summary.data;
  const maxDay = Math.max(1, ...(s?.daily.map((d) => d.total) ?? [1]));

  return (
    <>
      <PageHeader
        title="Gelir & Gider"
        subtitle="Satışlar otomatik gelir olarak sayılır. Kira, maaş gibi kalemleri elle ekle."
        actions={can("finance.manage") && (
          <>
            <Button variant="secondary" icon={<TrendingUp className="size-4" />} onClick={() => setAdd("INCOME")}>Gelir ekle</Button>
            <Button icon={<Plus className="size-4" />} onClick={() => setAdd("EXPENSE")}>Gider ekle</Button>
          </>
        )}
      />
      <Segmented className="mb-5" value={range} onChange={setRange} options={[
        { value: "today", label: "Bugün" }, { value: "yesterday", label: "Dün" }, { value: "7d", label: "Son 7 gün" }, { value: "month", label: "Bu ay" },
      ]} />

      {summary.isLoading ? <Spinner /> : s && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            <Kpi icon={<Receipt />} label="Satış" value={tl(s.sales)} sub={`${s.orderCount} fiş · ort. ${tl(s.avgTicket)}`} tone="brand" />
            <Kpi icon={<TrendingDown />} label="Gider" value={tl(s.expense)} sub={`Malzeme maliyeti ${tl(s.costOfGoods)}`} tone="red" />
            <Kpi icon={<Wallet />} label="Brüt kâr" value={tl(s.grossProfit)} sub={s.sales ? `%${((s.grossProfit / s.sales) * 100).toFixed(0)} marj` : "—"} tone="green" />
            <Kpi icon={<TrendingUp />} label="Net" value={tl(s.net)} sub={`Diğer gelir ${tl(s.otherIncome)}`} tone={s.net >= 0 ? "green" : "red"} />
          </div>
          <div className="grid lg:grid-cols-3 gap-3 mb-5">
            <div className="card p-5">
              <p className="font-bold mb-4">Ödeme tipleri</p>
              {[["CASH", "Nakit", Banknote, "bg-emerald-500"], ["CARD", "Kart", CreditCard, "bg-sky-500"]].map(([k, l, I, c]) => {
                const v = s.byMethod[k as string] ?? 0;
                const total = (s.byMethod.CASH ?? 0) + (s.byMethod.CARD ?? 0);
                const Icon = I as typeof Banknote;
                return (
                  <div key={k as string} className="mb-3">
                    <div className="flex items-center justify-between text-sm mb-1.5">
                      <span className="flex items-center gap-2 font-medium"><Icon className="size-4" />{l as string}</span>
                      <span className="font-bold">{tl(v)}</span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
                      <div className={cx("h-full rounded-full", c as string)} style={{ width: `${total ? (v / total) * 100 : 0}%` }} />
                    </div>
                  </div>
                );
              })}
              {s.discount > 0 && <p className="text-xs text-ink-mute mt-2">Toplam indirim: {tl(s.discount)}</p>}
            </div>
            <div className="card p-5 lg:col-span-2">
              <p className="font-bold mb-4">En çok satanlar</p>
              {!s.topItems.length ? <p className="text-sm text-ink-mute">Bu dönemde satış yok.</p> : (
                <div className="space-y-2.5">
                  {s.topItems.map((t, i) => (
                    <div key={t.name} className="flex items-center gap-3 text-sm">
                      <span className="w-5 text-ink-mute font-bold">{i + 1}</span>
                      <span className="flex-1 font-medium truncate">{t.name}</span>
                      <span className="text-ink-mute">{t.qty} adet</span>
                      <span className="w-24 text-right font-bold">{tl(t.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          {s.daily.length > 1 && (
            <div className="card p-5 mb-5">
              <p className="font-bold mb-4">Günlük satış</p>
              <div className="flex items-end gap-2 h-40">
                {s.daily.map((d) => (
                  <div key={d.day} className="flex-1 flex flex-col items-center gap-1 group">
                    <span className="text-[10px] text-ink-mute opacity-0 group-hover:opacity-100">{tl(d.total)}</span>
                    <div className="w-full max-w-10 rounded-t-lg bg-brand-500" style={{ height: `${(d.total / maxDay) * 100}%` }} />
                    <span className="text-[10px] text-ink-mute">{d.day.slice(8)}.{d.day.slice(5, 7)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <div className="card">
        <p className="font-bold px-5 pt-5 pb-3">Gelir / gider kayıtları</p>
        {!txs.data?.length ? <Empty title="Kayıt yok" text="Kira, fatura, maaş gibi giderleri ekleyerek net kârını gör." /> : (
          <div className="divide-y divide-line">
            {txs.data.map((t) => (
              <div key={t.id} className="flex items-center gap-3 px-5 py-3">
                <Badge tone={t.type === "INCOME" ? "green" : "red"}>{t.type === "INCOME" ? "Gelir" : "Gider"}</Badge>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold truncate">{t.category}</p>
                  <p className="text-xs text-ink-mute">{dateTime(t.date)}{t.note ? ` · ${t.note}` : ""}</p>
                </div>
                <span className={cx("font-bold", t.type === "INCOME" ? "text-emerald-600" : "text-red-600")}>{t.type === "INCOME" ? "+" : "−"}{tl(t.amount)}</span>
                {can("finance.manage") && (
                  <button onClick={() => confirm("Silinsin mi?") && del.mutate(t.id)} className="size-9 grid place-items-center rounded-lg text-ink-mute hover:text-red-500 hover:bg-red-500/10">
                    <Trash2 className="size-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      {add && <TxModal type={add} onClose={() => setAdd(null)} />}
    </>
  );
}

function Kpi({ icon, label, value, sub, tone }: { icon: React.ReactNode; label: string; value: string; sub: string; tone: "brand" | "green" | "red" }) {
  return (
    <div className="card p-4 sm:p-5">
      <div className={cx("size-10 rounded-xl grid place-items-center mb-3 [&>svg]:size-5",
        tone === "brand" && "bg-brand-500/15 text-brand-600", tone === "green" && "bg-emerald-500/15 text-emerald-600", tone === "red" && "bg-red-500/15 text-red-600")}>
        {icon}
      </div>
      <p className="text-sm text-ink-mute">{label}</p>
      <p className="text-xl sm:text-2xl font-extrabold tracking-tight">{value}</p>
      <p className="text-xs text-ink-mute mt-1">{sub}</p>
    </div>
  );
}

function TxModal({ type, onClose }: { type: "INCOME" | "EXPENSE"; onClose: () => void }) {
  const qc = useQueryClient();
  const cats = useQuery({ queryKey: ["fin-cats"], queryFn: () => api<{ income: string[]; expense: string[] }>("/finance/categories") });
  const list = type === "INCOME" ? cats.data?.income : cats.data?.expense;
  const [f, setF] = useState({ category: "", amount: "", note: "", date: new Date().toISOString().slice(0, 10) });
  const m = useMutation({
    mutationFn: () => api("/finance/transactions", { body: { type, category: f.category || list?.[0], amount: Number(f.amount.replace(",", ".")), note: f.note || undefined, date: new Date(f.date + "T12:00:00") } }),
    onSuccess: () => {
      toast.ok("Kaydedildi");
      qc.invalidateQueries({ queryKey: ["txs"] });
      qc.invalidateQueries({ queryKey: ["summary"] });
      onClose();
    },
    onError: toast.err,
  });
  return (
    <Modal open onClose={onClose} size="sm" title={type === "INCOME" ? "Gelir ekle" : "Gider ekle"} footer={<Button loading={m.isPending} disabled={!f.amount} onClick={() => m.mutate()}>Kaydet</Button>}>
      <div className="space-y-4">
        <Select label="Kategori" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
          {list?.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Input label="Tutar (₺)" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} autoFocus />
        <Input label="Tarih" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
        <Input label="Açıklama" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </div>
    </Modal>
  );
}
