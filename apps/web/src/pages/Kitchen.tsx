import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChefHat, Clock } from "lucide-react";
import { api } from "../lib/api";
import { minutesSince, time } from "../lib/format";
import type { OrderItem } from "../lib/types";
import { Button, Empty, Spinner, cx } from "../components/ui";
import { toast } from "../components/toast";

type KOrder = { id: string; no: number; createdAt: string; note?: string; table?: { name: string } | null; items: OrderItem[] };

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g).connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.2, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
    o.start();
    o.stop(ctx.currentTime + 0.4);
  } catch {
    /* ses desteklenmiyor */
  }
}

const NEXT: Record<string, "PREPARING" | "READY" | "SERVED"> = { NEW: "PREPARING", PREPARING: "READY", READY: "SERVED" };

export function KitchenPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["kitchen"], queryFn: () => api<KOrder[]>("/kitchen"), refetchInterval: 5000 });
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!data) return;
    const ids = new Set(data.flatMap((o) => o.items.map((i) => i.id)));
    if (seen.current && [...ids].some((id) => !seen.current!.has(id))) beep();
    seen.current = ids;
  }, [data]);

  const item = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api(`/kitchen/items/${id}`, { method: "PATCH", body: { status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["kitchen"] }),
    onError: toast.err,
  });
  const bump = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api(`/kitchen/orders/${id}/bump`, { body: { status } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["kitchen"] }),
    onError: toast.err,
  });

  if (isLoading) return <Spinner />;

  return (
    <div className="h-full flex flex-col">
      <div className="shrink-0 px-4 sm:px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold">Mutfak</h1>
          <p className="text-sm text-ink-mute">{data?.length ?? 0} aktif sipariş · kaleme dokun: Yeni → Hazırlanıyor → Hazır → Servis</p>
        </div>
      </div>
      <div className="flex-1 overflow-x-auto overflow-y-hidden px-4 sm:px-6 pb-4">
        {!data?.length ? (
          <Empty icon={<ChefHat className="size-6" />} title="Bekleyen sipariş yok" text="Yeni siparişler burada sesli uyarıyla belirir." />
        ) : (
          <div className="flex gap-4 h-full items-start">
            {data.map((o) => {
              const mins = minutesSince(o.createdAt);
              const allReady = o.items.every((i) => i.status === "READY");
              return (
                <div key={o.id} className="w-72 shrink-0 max-h-full flex flex-col card overflow-hidden">
                  <div className={cx("px-4 py-3 flex items-center justify-between text-white", mins >= 20 ? "bg-red-500" : mins >= 10 ? "bg-amber-500" : "bg-ink")}>
                    <div>
                      <p className="font-extrabold text-lg leading-tight">{o.table ? `Masa ${o.table.name}` : "Paket / Hızlı"}</p>
                      <p className="text-xs opacity-80">#{o.no} · {time(o.createdAt)}</p>
                    </div>
                    <span className="flex items-center gap-1 font-bold"><Clock className="size-4" /> {mins} dk</span>
                  </div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1">
                    {o.items.map((i) => (
                      <button
                        key={i.id}
                        onClick={() => item.mutate({ id: i.id, status: NEXT[i.status] })}
                        className={cx(
                          "w-full text-left rounded-xl px-3 py-2.5 flex items-start gap-3 transition border",
                          i.status === "NEW" && "border-sky-500/30 bg-sky-500/5",
                          i.status === "PREPARING" && "border-amber-500/40 bg-amber-500/10",
                          i.status === "READY" && "border-emerald-500/40 bg-emerald-500/10 opacity-70",
                        )}
                      >
                        <span className="text-xl font-extrabold w-8 shrink-0">{Number(i.quantity)}×</span>
                        <span className="flex-1">
                          <span className={cx("font-semibold block", i.status === "READY" && "line-through")}>{i.name}</span>
                          {i.note && <span className="text-sm text-brand-600 font-medium block">{i.note}</span>}
                          <span className="text-xs text-ink-mute">{{ NEW: "Yeni", PREPARING: "Hazırlanıyor", READY: "Hazır" }[i.status as "NEW"]}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="p-2 border-t border-line">
                    <Button
                      className="w-full"
                      size="lg"
                      variant={allReady ? "success" : "primary"}
                      onClick={() => bump.mutate({ id: o.id, status: allReady ? "SERVED" : "READY" })}
                    >
                      {allReady ? "Servis edildi" : "Tümü hazır"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
