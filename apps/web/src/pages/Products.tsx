import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Beaker, ImagePlus, Layers, Package, Plus, Search, Tag, Trash2, Wheat } from "lucide-react";
import { PRODUCT_TYPES, UNITS, type ProductType } from "@kasa/shared";
import { api, imgUrl } from "../lib/api";
import { qty, resizeImage, tl } from "../lib/format";
import type { Category, Product, ProductDetail } from "../lib/types";
import { Badge, Button, Empty, Input, Modal, PageHeader, Segmented, Select, Spinner, Toggle, cx } from "../components/ui";
import { toast } from "../components/toast";

type Tab = ProductType | "CAT";
const TYPE_ICON = { SALE: Package, SEMI: Layers, RAW: Wheat };

export function ProductsPage() {
  const [tab, setTab] = useState<Tab>("SALE");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<{ id?: string; type: ProductType } | null>(null);
  const products = useQuery({ queryKey: ["products", "all"], queryFn: () => api<Product[]>("/products") });
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories") });
  const catMap = new Map((categories.data ?? []).map((c) => [c.id, c]));

  const list = useMemo(() => {
    const t = q.trim().toLocaleLowerCase("tr-TR");
    return (products.data ?? []).filter((p) => p.type === tab && (!t || p.name.toLocaleLowerCase("tr-TR").includes(t)));
  }, [products.data, tab, q]);

  const subtitle = {
    SALE: "Kasada satılan ürünler. Reçete eklersen satışta bileşenler stoktan düşer.",
    SEMI: "Hammaddelerden hazırlanan ara ürünler (köfte, sos, hamur...). Önceden üretilip stoğa girebilir.",
    RAW: "Satın aldığın ve reçetelerde kullandığın malzemeler.",
    CAT: "Kasada ürünleri gruplayan kategoriler.",
  }[tab];

  return (
    <>
      <PageHeader
        title="Ürün & Reçete"
        subtitle={subtitle}
        actions={
          tab === "CAT" ? null : (
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing({ type: tab })}>
              Yeni {PRODUCT_TYPES[tab].toLocaleLowerCase("tr-TR")}
            </Button>
          )
        }
      />
      <div className="flex flex-wrap gap-3 mb-5">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "SALE", label: "Satış ürünleri" },
            { value: "SEMI", label: "Yarı mamuller" },
            { value: "RAW", label: "Hammaddeler" },
            { value: "CAT", label: "Kategoriler" },
          ]}
        />
        {tab !== "CAT" && (
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
            <input className="input pl-9" placeholder="Ara" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
      </div>

      {tab === "CAT" ? (
        <Categories />
      ) : products.isLoading ? (
        <Spinner />
      ) : !list.length ? (
        <Empty
          icon={(() => { const I = TYPE_ICON[tab]; return <I className="size-6" />; })()}
          title="Henüz kayıt yok"
          action={<Button onClick={() => setEditing({ type: tab })} icon={<Plus className="size-4" />}>Ekle</Button>}
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="hidden md:grid grid-cols-[1fr_140px_120px_120px_110px] gap-4 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-ink-mute border-b border-line">
            <span>Ad</span>
            <span>{tab === "SALE" ? "Kategori" : "Birim"}</span>
            <span className="text-right">{tab === "SALE" ? "Fiyat" : "Birim maliyet"}</span>
            <span className="text-right">{tab === "SALE" ? "Maliyet / Kâr" : "Stok"}</span>
            <span className="text-right">Reçete</span>
          </div>
          <div className="divide-y divide-line">
            {list.map((p) => {
              const c = p.categoryId ? catMap.get(p.categoryId) : undefined;
              const margin = Number(p.price) > 0 ? ((Number(p.price) - p.unitCost) / Number(p.price)) * 100 : 0;
              const low = p.trackStock && Number(p.stock) <= Number(p.minStock);
              return (
                <button
                  key={p.id}
                  onClick={() => setEditing({ id: p.id, type: p.type })}
                  className="w-full grid grid-cols-[1fr_auto] md:grid-cols-[1fr_140px_120px_120px_110px] gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-surface-3/50 items-center"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Thumb p={p} color={c?.color} icon={c?.icon} />
                    <span className="min-w-0">
                      <span className={cx("font-semibold block truncate", !p.active && "line-through text-ink-mute")}>{p.name}</span>
                      {!p.active && <Badge>Pasif</Badge>}
                    </span>
                  </span>
                  <span className="hidden md:block text-sm text-ink-soft truncate">{tab === "SALE" ? (c?.name ?? "—") : p.unit}</span>
                  <span className="text-right font-semibold">{tab === "SALE" ? tl(p.price) : tl(p.unitCost)}</span>
                  <span className="hidden md:block text-right text-sm">
                    {tab === "SALE" ? (
                      <>
                        <span className="text-ink-mute">{tl(p.unitCost)}</span>{" "}
                        <Badge tone={margin >= 60 ? "green" : margin >= 30 ? "amber" : "red"}>%{margin.toFixed(0)}</Badge>
                      </>
                    ) : p.trackStock ? (
                      <span className={cx("font-semibold", low && "text-red-600")}>{qty(p.stock, p.unit)}</span>
                    ) : "—"}
                  </span>
                  <span className="hidden md:block text-right">
                    {p.recipeCount ? <Badge tone="brand">{p.recipeCount} bileşen</Badge> : <span className="text-ink-mute text-sm">—</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {editing && <ProductEditor id={editing.id} type={editing.type} onClose={() => setEditing(null)} />}
    </>
  );
}

function Thumb({ p, color = "#f26b1d", icon }: { p: Product; color?: string; icon?: string | null }) {
  const src = imgUrl(p.id, p.imageVersion);
  return (
    <span className="size-11 rounded-xl overflow-hidden shrink-0 grid place-items-center text-lg font-bold" style={{ background: `${color}22`, color }}>
      {src ? <img src={src} className="size-full object-cover" alt="" /> : icon ?? p.name.slice(0, 1)}
    </span>
  );
}

type RecipeRow = { componentId: string; quantity: string };

function ProductEditor({ id, type, onClose }: { id?: string; type: ProductType; onClose: () => void }) {
  const qc = useQueryClient();
  const detail = useQuery({ queryKey: ["product", id], queryFn: () => api<ProductDetail>(`/products/${id}`), enabled: !!id });
  const all = useQuery({ queryKey: ["products", "all"], queryFn: () => api<Product[]>("/products") });
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories") });

  if (id && !detail.data) return <Modal open onClose={onClose} side="right" title="Yükleniyor"><Spinner /></Modal>;
  return <EditorForm key={id ?? "new"} initial={detail.data} type={type} all={all.data ?? []} categories={categories.data ?? []} onClose={onClose} onSaved={() => {
    qc.invalidateQueries({ queryKey: ["products"] });
    qc.invalidateQueries({ queryKey: ["product"] });
    onClose();
  }} />;
}

function EditorForm({
  initial, type, all, categories, onClose, onSaved,
}: { initial?: ProductDetail; type: ProductType; all: Product[]; categories: Category[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: initial?.name ?? "",
    categoryId: initial?.categoryId ?? categories[0]?.id ?? "",
    description: initial?.description ?? "",
    unit: initial?.unit ?? (type === "RAW" ? "kg" : "adet"),
    price: initial ? String(Number(initial.price)) : "",
    cost: initial ? String(Number(initial.cost)) : "",
    vatRate: initial?.vatRate ?? 10,
    barcode: initial?.barcode ?? "",
    trackStock: initial?.trackStock ?? type !== "SALE",
    minStock: initial ? String(Number(initial.minStock)) : "0",
    explodeRecipe: initial?.explodeRecipe ?? false,
    showInMenu: initial?.showInMenu ?? type === "SALE",
    active: initial?.active ?? true,
  });
  const [image, setImage] = useState<string | null | undefined>(undefined);
  const [recipe, setRecipe] = useState<RecipeRow[]>(initial?.recipe.map((r) => ({ componentId: r.componentId, quantity: String(Number(r.quantity)) })) ?? []);
  const [pick, setPick] = useState("");
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const byId = new Map(all.map((p) => [p.id, p]));
  const components = all.filter((p) => p.id !== initial?.id && (p.type === "RAW" || p.type === "SEMI") && !recipe.some((r) => r.componentId === p.id));
  const recipeCost = recipe.reduce((s, r) => s + Number(r.quantity.replace(",", ".") || 0) * (byId.get(r.componentId)?.unitCost ?? 0), 0);
  const hasRecipe = recipe.length > 0;
  const price = Number(f.price.replace(",", ".") || 0);
  const unitCost = hasRecipe ? recipeCost : Number(f.cost.replace(",", ".") || 0);
  const imgSrc = image === undefined ? (initial ? imgUrl(initial.id, initial.imageVersion) : null) : image;

  const save = useMutation({
    mutationFn: () => {
      const body = {
        type,
        name: f.name,
        categoryId: type === "SALE" ? f.categoryId || null : null,
        description: f.description || null,
        unit: f.unit,
        price: type === "SALE" ? price : 0,
        cost: Number(f.cost.replace(",", ".") || 0),
        vatRate: Number(f.vatRate),
        barcode: f.barcode || null,
        trackStock: f.trackStock,
        minStock: Number(f.minStock.replace(",", ".") || 0),
        explodeRecipe: f.explodeRecipe,
        showInMenu: f.showInMenu,
        active: f.active,
        image,
        recipe: type === "RAW" ? undefined : recipe.map((r) => ({ componentId: r.componentId, quantity: Number(r.quantity.replace(",", ".")) })).filter((r) => r.quantity > 0),
      };
      return initial ? api(`/products/${initial.id}`, { method: "PUT", body }) : api("/products", { body });
    },
    onSuccess: () => {
      toast.ok("Kaydedildi");
      onSaved();
    },
    onError: toast.err,
  });

  const del = useMutation({
    mutationFn: () => api<{ archived?: boolean }>(`/products/${initial!.id}`, { method: "DELETE" }),
    onSuccess: (r) => {
      toast.ok(r.archived ? "Geçmiş satışı olduğu için pasife alındı" : "Silindi");
      onSaved();
    },
    onError: toast.err,
  });

  return (
    <Modal
      open
      side="right"
      onClose={onClose}
      title={initial ? initial.name : `Yeni ${PRODUCT_TYPES[type].toLocaleLowerCase("tr-TR")}`}
      footer={
        <>
          {initial && (
            <Button variant="danger" className="mr-auto" loading={del.isPending} onClick={() => confirm("Silinsin mi?") && del.mutate()} icon={<Trash2 className="size-4" />}>
              Sil
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>Vazgeç</Button>
          <Button loading={save.isPending} disabled={!f.name.trim()} onClick={() => save.mutate()}>Kaydet</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="flex gap-4">
          {type === "SALE" && (
            <label className="size-24 shrink-0 rounded-2xl border-2 border-dashed border-line grid place-items-center cursor-pointer overflow-hidden relative hover:border-brand-400">
              {imgSrc ? <img src={imgSrc} className="absolute inset-0 size-full object-cover" alt="" /> : <ImagePlus className="size-7 text-ink-mute" />}
              <input
                type="file" accept="image/*" className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setImage(await resizeImage(file));
                }}
              />
            </label>
          )}
          <div className="flex-1 space-y-3">
            <Input label="Ad" value={f.name} onChange={(e) => set("name", e.target.value)} autoFocus />
            {type === "SALE" && imgSrc && (
              <button className="text-xs text-red-600 font-semibold" onClick={() => setImage(null)}>Görseli kaldır</button>
            )}
          </div>
        </div>

        {type === "SALE" && (
          <div className="grid grid-cols-2 gap-3">
            <Select label="Kategori" value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
              <option value="">Kategorisiz</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
            </Select>
            <Input label="Satış fiyatı (₺, KDV dahil)" inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} />
            <Select label="KDV" value={f.vatRate} onChange={(e) => set("vatRate", Number(e.target.value))}>
              {[0, 1, 10, 20].map((v) => <option key={v} value={v}>%{v}</option>)}
            </Select>
            <Input label="Barkod" value={f.barcode} onChange={(e) => set("barcode", e.target.value)} />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Select label="Birim" value={f.unit} onChange={(e) => set("unit", e.target.value)}>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </Select>
          {!hasRecipe && (
            <Input label={`Birim maliyet (₺ / ${f.unit})`} inputMode="decimal" value={f.cost} onChange={(e) => set("cost", e.target.value)} hint={type === "RAW" ? "Stok girişinde alış fiyatıyla güncellenir" : undefined} />
          )}
        </div>

        {type !== "RAW" && (
          <div className="rounded-2xl border border-line">
            <div className="flex items-center justify-between px-4 py-3 border-b border-line">
              <div className="flex items-center gap-2">
                <Beaker className="size-5 text-brand-500" />
                <span className="font-bold">Reçete</span>
                <span className="text-xs text-ink-mute">1 {f.unit} için</span>
              </div>
              <span className="text-sm font-bold">{tl(recipeCost)}</span>
            </div>
            <div className="p-3 space-y-2">
              {recipe.map((r, i) => {
                const c = byId.get(r.componentId);
                const line = Number(r.quantity.replace(",", ".") || 0) * (c?.unitCost ?? 0);
                return (
                  <div key={r.componentId} className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">{c?.name}</p>
                      <p className="text-xs text-ink-mute">{c && PRODUCT_TYPES[c.type]} · {tl(c?.unitCost ?? 0)}/{c?.unit}</p>
                    </div>
                    <div className="relative w-28">
                      <input
                        className="input h-10 pr-10 text-right"
                        inputMode="decimal"
                        value={r.quantity}
                        onChange={(e) => setRecipe((rs) => rs.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-ink-mute">{c?.unit}</span>
                    </div>
                    <span className="w-20 text-right text-sm font-semibold">{tl(line)}</span>
                    <button onClick={() => setRecipe((rs) => rs.filter((_, j) => j !== i))} className="size-9 grid place-items-center rounded-lg hover:bg-red-500/10 text-red-500">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                );
              })}
              <Select value={pick} onChange={(e) => {
                if (!e.target.value) return;
                setRecipe((rs) => [...rs, { componentId: e.target.value, quantity: "" }]);
                setPick("");
              }}>
                <option value="">+ Bileşen ekle (hammadde veya yarı mamul)</option>
                <optgroup label="Hammaddeler">
                  {components.filter((c) => c.type === "RAW").map((c) => <option key={c.id} value={c.id}>{c.name} ({c.unit})</option>)}
                </optgroup>
                <optgroup label="Yarı mamuller">
                  {components.filter((c) => c.type === "SEMI").map((c) => <option key={c.id} value={c.id}>{c.name} ({c.unit})</option>)}
                </optgroup>
              </Select>
            </div>
          </div>
        )}

        {type === "SALE" && price > 0 && (
          <div className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Maliyet" value={tl(unitCost)} />
            <Stat label="Brüt kâr" value={tl(price - unitCost)} />
            <Stat label="Kâr oranı" value={`%${(((price - unitCost) / price) * 100).toFixed(0)}`} />
          </div>
        )}

        <div className="space-y-3 rounded-2xl bg-surface-2 p-4">
          {type === "SEMI" && hasRecipe && (
            <Toggle
              checked={!f.explodeRecipe}
              onChange={(v) => set("explodeRecipe", !v)}
              label="Önceden üretilip stokta tutulur"
              hint={f.explodeRecipe ? "Kapalı: kullanıldığı anda hammaddeleri düşülür (ör. sos)." : "Açık: Stok > Üretim ile stoğa girilir, satışta kendi stoğundan düşer (ör. köfte)."}
            />
          )}
          {(!hasRecipe || type !== "SALE") && (
            <Toggle checked={f.trackStock} onChange={(v) => set("trackStock", v)} label="Stok takibi" hint={type === "SALE" ? "Hazır alınıp satılan ürünler için (şişe su, paketli ürün)." : undefined} />
          )}
          {f.trackStock && (
            <Input label={`Kritik stok seviyesi (${f.unit})`} inputMode="decimal" value={f.minStock} onChange={(e) => set("minStock", e.target.value)} />
          )}
          {type === "SALE" && <Toggle checked={f.showInMenu} onChange={(v) => set("showInMenu", v)} label="QR menüde göster" />}
          <Toggle checked={f.active} onChange={(v) => set("active", v)} label="Aktif" hint="Pasif ürünler kasada görünmez." />
        </div>

        {type === "SALE" && (
          <label className="block">
            <span className="label">Açıklama (QR menüde görünür)</span>
            <textarea className="input h-20 py-2" value={f.description} onChange={(e) => set("description", e.target.value)} />
          </label>
        )}

        {initial?.usedIn.length ? (
          <p className="text-sm text-ink-mute">
            Kullanıldığı reçeteler: {initial.usedIn.map((u) => u.parent.name).join(", ")}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-3 py-2.5">
      <p className="text-xs text-ink-mute">{label}</p>
      <p className="font-bold">{value}</p>
    </div>
  );
}

const COLORS = ["#f26b1d", "#ef4444", "#ec4899", "#a855f7", "#6366f1", "#0ea5e9", "#14b8a6", "#22c55e", "#eab308", "#78716c"];
const ICONS = ["☕", "🧊", "🥤", "🍵", "🍔", "🍕", "🥗", "🍝", "🥪", "🍟", "🍰", "🍨", "🥐", "🍳", "🍺", "🍷", "👕", "👖", "👗", "👟", "🧢", "👜"];

function Categories() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories") });
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const save = useMutation({
    mutationFn: (c: Partial<Category>) => {
      const body = { name: c.name, color: c.color, icon: c.icon, sortOrder: Number(c.sortOrder ?? 0) };
      return c.id ? api(`/categories/${c.id}`, { method: "PUT", body }) : api("/categories", { body });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["categories"] });
      setEdit(null);
    },
    onError: toast.err,
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/categories/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["categories"] });
      setEdit(null);
    },
  });
  if (isLoading) return <Spinner />;
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {data?.map((c) => (
          <button key={c.id} onClick={() => setEdit(c)} className="card p-4 text-left hover:border-ink-mute">
            <span className="size-12 rounded-xl grid place-items-center text-2xl mb-3" style={{ background: `${c.color}22` }}>{c.icon ?? <Tag style={{ color: c.color }} />}</span>
            <p className="font-semibold">{c.name}</p>
          </button>
        ))}
        <button onClick={() => setEdit({ name: "", color: COLORS[0], icon: ICONS[0], sortOrder: data?.length ?? 0 })} className="rounded-2xl border-2 border-dashed border-line p-4 grid place-items-center text-ink-mute hover:border-brand-400 hover:text-brand-500 min-h-[120px]">
          <Plus className="size-6" />
        </button>
      </div>
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Kategoriyi düzenle" : "Yeni kategori"}
        size="sm"
        footer={
          <>
            {edit?.id && <Button variant="danger" className="mr-auto" onClick={() => confirm("Silinsin mi? Ürünler kategorisiz kalır.") && del.mutate(edit.id!)}>Sil</Button>}
            <Button loading={save.isPending} onClick={() => edit && save.mutate(edit)} disabled={!edit?.name}>Kaydet</Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-4">
            <Input label="Ad" value={edit.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
            <div>
              <span className="label">Renk</span>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button key={c} onClick={() => setEdit({ ...edit, color: c })} className={cx("size-9 rounded-full border-4", edit.color === c ? "border-ink" : "border-transparent")} style={{ background: c }} />
                ))}
              </div>
            </div>
            <div>
              <span className="label">Simge</span>
              <div className="flex flex-wrap gap-1.5">
                {ICONS.map((i) => (
                  <button key={i} onClick={() => setEdit({ ...edit, icon: i })} className={cx("size-10 rounded-xl text-xl", edit.icon === i ? "bg-brand-500/20 ring-2 ring-brand-500" : "bg-surface-3")}>{i}</button>
                ))}
              </div>
            </div>
            <Input label="Sıra" type="number" value={edit.sortOrder ?? 0} onChange={(e) => setEdit({ ...edit, sortOrder: Number(e.target.value) })} />
          </div>
        )}
      </Modal>
    </>
  );
}
