import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock, LayoutGrid, Users } from "lucide-react";
import { api } from "../lib/api";
import { durationLabel, tl } from "../lib/format";
import type { Area, Table } from "../lib/types";
import { Empty, PageHeader, Segmented, Spinner, cx } from "../components/ui";

export function TablesPage() {
  const nav = useNavigate();
  const [area, setArea] = useState("all");
  const { data, isLoading } = useQuery({
    queryKey: ["tables"],
    queryFn: () => api<{ areas: Area[]; tables: Table[] }>("/tables"),
    refetchInterval: 10_000,
  });
  if (isLoading || !data) return <Spinner />;

  const areaIdx = new Map(data.areas.map((a, i) => [a.id, i]));
  const list = data.tables
    .filter((t) => area === "all" || t.areaId === area)
    .sort((a, b) => (areaIdx.get(a.areaId ?? "") ?? 99) - (areaIdx.get(b.areaId ?? "") ?? 99) || a.sortOrder - b.sortOrder);
  const busy = data.tables.filter((t) => t.openOrder);
  const open = busy.reduce((s, t) => s + Number(t.openOrder!.total), 0);

  return (
    <>
      <PageHeader title="Masalar" subtitle={`${busy.length} / ${data.tables.length} masa dolu · açık hesap ${tl(open)}`} />
      <Segmented
        className="mb-5 max-w-full"
        value={area}
        onChange={setArea}
        options={[{ value: "all", label: "Tümü" }, ...data.areas.map((a) => ({ value: a.id, label: a.name }))]}
      />
      {!list.length ? (
        <Empty icon={<LayoutGrid className="size-6" />} title="Masa yok" text="Ayarlar > Masalar bölümünden masa ekleyebilirsin." />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
          {list.map((t) => {
            const o = t.openOrder;
            return (
              <button
                key={t.id}
                onClick={() => nav(`/kasa?masa=${t.id}`)}
                className={cx(
                  "relative aspect-[5/4] rounded-2xl p-4 flex flex-col justify-between text-left border-2 transition active:scale-[.97] shadow-soft",
                  o ? "bg-brand-500 border-brand-500 text-white shadow-brand-500/25" : "bg-surface border-line hover:border-brand-300",
                )}
              >
                <div className="flex items-start justify-between">
                  <span className="text-2xl font-extrabold">{t.name}</span>
                  <span className={cx("flex items-center gap-1 text-xs font-semibold", o ? "text-white/80" : "text-ink-mute")}>
                    <Users className="size-3.5" /> {t.seats}
                  </span>
                </div>
                {o ? (
                  <div>
                    <p className="text-xl font-extrabold">{tl(Number(o.total) - o.paid)}</p>
                    <p className="text-xs text-white/80 flex items-center gap-1 mt-0.5">
                      <Clock className="size-3.5" /> {durationLabel(o.createdAt)} · {o.itemCount} kalem
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-ink-mute font-medium">Boş</p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
