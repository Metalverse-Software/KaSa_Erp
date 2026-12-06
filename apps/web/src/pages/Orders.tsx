import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer, Receipt } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { dateTime, tl } from "../lib/format";
import { printReceipt } from "../lib/receipt";
import type { Order } from "../lib/types";
import { Badge, Button, Empty, Modal, PageHeader, Segmented, Spinner } from "../components/ui";
import { toast } from "../components/toast";

export function OrdersPage() {
  const { me, can } = useAuth();
  const qc = useQueryClient();
  const [status, setStatus] = useState<"PAID" | "OPEN" | "CANCELLED">("PAID");
  const [sel, setSel] = useState<Order | null>(null);
  const { data, isLoading } = useQuery({ queryKey: ["orders", status], queryFn: () => api<Order[]>(`/orders?status=${status}`) });

  return (
    <>
      <PageHeader title="Satışlar" subtitle="Son 100 sipariş" />
      <Segmented
        className="mb-5"
        value={status}
        onChange={setStatus}
        options={[{ value: "PAID", label: "Ödenen" }, { value: "OPEN", label: "Açık" }, { value: "CANCELLED", label: "İptal" }]}
      />
      {isLoading ? <Spinner /> : !data?.length ? (
        <Empty icon={<Receipt className="size-6" />} title="Kayıt yok" />
      ) : (
        <div className="card divide-y divide-line">
          {data.map((o) => (
            <button key={o.id} onClick={() => setSel(o)} className="w-full flex items-center gap-4 px-4 py-3.5 text-left hover:bg-surface-3/50">
              <div className="size-11 rounded-xl bg-surface-3 grid place-items-center font-bold text-sm">#{o.no}</div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{o.table ? `Masa ${o.table.name}` : "Hızlı satış"} · {o.items.filter((i) => i.status !== "CANCELLED").length} kalem</p>
                <p className="text-xs text-ink-mute">{dateTime(o.closedAt ?? o.createdAt)} · {o.user?.name ?? "-"}</p>
              </div>
              <div className="text-right">
                <p className="font-bold">{tl(o.total)}</p>
                <div className="flex gap-1 justify-end mt-0.5">
                  {o.payments.map((p) => <Badge key={p.id} tone={p.method === "CASH" ? "green" : "blue"}>{p.method === "CASH" ? "Nakit" : "Kart"}</Badge>)}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      <Modal
        open={!!sel}
        onClose={() => setSel(null)}
        title={sel ? `Fiş #${sel.no}` : ""}
        footer={
          sel && (
            <>
              {sel.status === "OPEN" && can("pos.cancel") && (
                <Button
                  variant="danger"
                  onClick={async () => {
                    if (!confirm("Sipariş iptal edilsin mi?")) return;
                    try {
                      await api(`/orders/${sel.id}/cancel`, { body: {} });
                      toast.ok("Sipariş iptal edildi");
                      setSel(null);
                      qc.invalidateQueries();
                    } catch (e) {
                      toast.err(e);
                    }
                  }}
                >
                  İptal et
                </Button>
              )}
              <Button variant="secondary" icon={<Printer className="size-4" />} onClick={() => me && printReceipt(sel, me.tenant)}>Yazdır</Button>
            </>
          )
        }
      >
        {sel && (
          <div className="space-y-2 text-sm">
            {sel.items.map((i) => (
              <div key={i.id} className={`flex justify-between ${i.status === "CANCELLED" ? "line-through text-ink-mute" : ""}`}>
                <span>{Number(i.quantity)} × {i.name}</span>
                <span className="font-semibold">{tl(Number(i.unitPrice) * Number(i.quantity))}</span>
              </div>
            ))}
            <div className="border-t border-line pt-2 mt-2 space-y-1">
              {Number(sel.discount) > 0 && <div className="flex justify-between text-ink-mute"><span>İndirim</span><span>-{tl(sel.discount)}</span></div>}
              <div className="flex justify-between text-base font-bold"><span>Toplam</span><span>{tl(sel.total)}</span></div>
              {sel.payments.map((p) => (
                <div key={p.id} className="flex justify-between text-ink-mute"><span>{p.method === "CASH" ? "Nakit" : "Kart"}</span><span>{tl(p.amount)}</span></div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
