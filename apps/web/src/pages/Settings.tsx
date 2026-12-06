import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Moon, Plus, QrCode, Sun, Trash2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { BUSINESS_TYPES, type BusinessType } from "@kasa/shared";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useTheme } from "../lib/theme";
import type { Area, Table } from "../lib/types";
import { Button, Input, Modal, PageHeader, Select, Toggle } from "../components/ui";
import { toast } from "../components/toast";

export function SettingsPage() {
  const { me, can, refresh } = useAuth();
  const { dark, toggle } = useTheme();
  const t = me!.tenant;
  const [f, setF] = useState({ name: t.name, businessType: t.businessType, phone: t.phone ?? "", address: t.address ?? "", receiptNote: t.receiptNote ?? "" });
  const save = useMutation({
    mutationFn: () => api("/tenant", { method: "PUT", body: f }),
    onSuccess: async () => { toast.ok("Kaydedildi"); await refresh(); },
    onError: toast.err,
  });
  const menuUrl = `${location.origin}/m/${t.slug}`;

  return (
    <>
      <PageHeader title="Ayarlar" />
      <div className="grid lg:grid-cols-2 gap-4">
        <section className="card p-5 space-y-4">
          <h2 className="font-bold text-lg">Görünüm</h2>
          <div className="grid grid-cols-2 gap-2">
            {[{ d: false, l: "Gündüz", I: Sun }, { d: true, l: "Gece", I: Moon }].map(({ d, l, I }) => (
              <button key={l} onClick={() => d !== dark && toggle()} className={`h-24 rounded-2xl border-2 flex flex-col items-center justify-center gap-2 font-semibold ${dark === d ? "border-brand-500 bg-brand-500/10" : "border-line"}`}>
                <I className="size-6" /> {l}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-mute">Tercih bu cihazda saklanır; her kasa / tablet ayrı seçebilir.</p>
        </section>

        <section className="card p-5 space-y-4">
          <h2 className="font-bold text-lg flex items-center gap-2"><QrCode className="size-5" /> QR menü</h2>
          <div className="flex gap-4 items-center">
            <div className="bg-white p-2 rounded-xl"><QRCodeSVG value={menuUrl} size={112} /></div>
            <div className="min-w-0 space-y-2">
              <p className="text-sm text-ink-mute">Müşteriler bu kodu okutarak menünü görür.</p>
              <p className="text-xs font-mono break-all">{menuUrl}</p>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" icon={<Copy className="size-4" />} onClick={() => { navigator.clipboard.writeText(menuUrl); toast.ok("Kopyalandı"); }}>Kopyala</Button>
                <a href={menuUrl} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary" icon={<ExternalLink className="size-4" />}>Aç</Button></a>
              </div>
            </div>
          </div>
        </section>

        {can("settings.manage") && (
          <section className="card p-5 space-y-4">
            <h2 className="font-bold text-lg">İşletme bilgileri</h2>
            <Input label="İşletme adı" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <Select label="İşletme tipi" value={f.businessType} onChange={(e) => setF({ ...f, businessType: e.target.value as BusinessType })}>
              {(Object.keys(BUSINESS_TYPES) as BusinessType[]).map((k) => <option key={k} value={k}>{BUSINESS_TYPES[k]}</option>)}
            </Select>
            <Input label="Telefon" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            <Input label="Adres" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
            <Input label="Fiş alt notu" value={f.receiptNote} onChange={(e) => setF({ ...f, receiptNote: e.target.value })} />
            <Button loading={save.isPending} onClick={() => save.mutate()}>Kaydet</Button>
          </section>
        )}

        {can("tables.manage") && t.businessType === "RESTAURANT" && <TablesSettings slug={t.slug} />}
      </div>
    </>
  );
}

function TablesSettings({ slug }: { slug: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["tables"], queryFn: () => api<{ areas: Area[]; tables: Table[] }>("/tables") });
  const [bulk, setBulk] = useState<{ areaId: string; prefix: string; count: string } | null>(null);
  const [qr, setQr] = useState(false);
  const inv = () => qc.invalidateQueries({ queryKey: ["tables"] });
  const run = async (fn: () => Promise<unknown>) => {
    try { await fn(); inv(); } catch (e) { toast.err(e); }
  };

  return (
    <section className="card p-5 space-y-4 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-lg">Bölgeler ve masalar</h2>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" icon={<QrCode className="size-4" />} onClick={() => setQr(true)}>Masa QR kodları</Button>
          <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => {
            const name = prompt("Bölge adı (ör. Teras)");
            if (name) run(() => api("/areas", { body: { name, sortOrder: data?.areas.length ?? 0 } }));
          }}>Bölge</Button>
        </div>
      </div>
      {[...(data?.areas ?? []), { id: "", name: "Bölgesiz", sortOrder: 99 }].map((a) => {
        const ts = data?.tables.filter((t) => (t.areaId ?? "") === a.id) ?? [];
        if (!a.id && !ts.length) return null;
        return (
          <div key={a.id || "none"} className="rounded-2xl border border-line p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="font-semibold">{a.name} <span className="text-ink-mute text-sm">· {ts.length} masa</span></p>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setBulk({ areaId: a.id, prefix: a.name.slice(0, 1).toLocaleUpperCase("tr-TR"), count: "4" })}>Masa ekle</Button>
                {a.id && <Button size="sm" variant="ghost" onClick={() => confirm(`${a.name} silinsin mi? Masalar bölgesiz kalır.`) && run(() => api(`/areas/${a.id}`, { method: "DELETE" }))}><Trash2 className="size-4" /></Button>}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {ts.map((t) => (
                <span key={t.id} className="inline-flex items-center gap-1 h-10 pl-3 pr-1 rounded-xl bg-surface-3 font-semibold text-sm">
                  {t.name}
                  <button className="size-8 grid place-items-center rounded-lg text-ink-mute hover:text-red-500" onClick={() => run(() => api(`/tables/${t.id}`, { method: "DELETE" }))}>
                    <Trash2 className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        );
      })}
      <Modal open={!!bulk} onClose={() => setBulk(null)} size="sm" title="Masa ekle" footer={
        <Button onClick={() => bulk && run(async () => { await api("/tables/bulk", { body: { areaId: bulk.areaId || null, prefix: bulk.prefix, count: Number(bulk.count) } }); setBulk(null); })}>Ekle</Button>
      }>
        {bulk && (
          <div className="grid grid-cols-2 gap-3">
            <Input label="Ön ek" value={bulk.prefix} onChange={(e) => setBulk({ ...bulk, prefix: e.target.value })} hint="ör. S → S1, S2…" />
            <Input label="Adet" type="number" value={bulk.count} onChange={(e) => setBulk({ ...bulk, count: e.target.value })} />
          </div>
        )}
      </Modal>
      <Modal open={qr} onClose={() => setQr(false)} size="xl" title="Masa QR kodları" footer={<Button onClick={() => window.print()}>Yazdır</Button>}>
        <TableQrs slug={slug} tables={data?.tables ?? []} />
      </Modal>
    </section>
  );
}

function TableQrs({ slug, tables }: { slug: string; tables: Table[] }) {
  const [onlyMenu, setOnlyMenu] = useState(false);
  return (
    <div className="space-y-4">
      <Toggle checked={onlyMenu} onChange={setOnlyMenu} label="Tüm masalar için tek QR" />
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(onlyMenu ? [null] : tables).map((t) => (
          <div key={t?.id ?? "all"} className="rounded-2xl border border-line p-3 flex flex-col items-center gap-2 bg-white text-black">
            <QRCodeSVG value={`${location.origin}/m/${slug}${t ? `?masa=${encodeURIComponent(t.name)}` : ""}`} size={120} />
            <span className="font-bold">{t ? `Masa ${t.name}` : "Menü"}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
