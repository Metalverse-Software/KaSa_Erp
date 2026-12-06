import { useEffect, useState } from "react";
import { Banknote, CreditCard, Delete } from "lucide-react";
import { PAYMENT_METHODS, type PaymentMethod } from "@kasa/shared";
import { Button, Modal, cx } from "./ui";
import { tl } from "../lib/format";

/** Dokunmatik ödeme ekranı: nakit/kart, parçalı ödeme, para üstü. */
export function PaymentModal({
  open, onClose, remaining, onPay, busy,
}: { open: boolean; onClose: () => void; remaining: number; onPay: (method: PaymentMethod, amount: number) => void; busy?: boolean }) {
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [entry, setEntry] = useState("");
  useEffect(() => {
    if (open) setEntry("");
  }, [open, remaining]);

  const amount = entry ? Number(entry.replace(",", ".")) : remaining;
  const change = method === "CASH" ? Math.max(0, amount - remaining) : 0;
  const partial = amount < remaining;
  const press = (k: string) => {
    if (k === "del") return setEntry((e) => e.slice(0, -1));
    if (k === "," && entry.includes(",")) return;
    if (entry.includes(",") && entry.split(",")[1].length >= 2) return;
    setEntry((e) => (e === "0" && k !== "," ? k : e + k));
  };
  const quick = [remaining, ...[50, 100, 200, 500, 1000].filter((v) => v > remaining).slice(0, 3)];

  return (
    <Modal open={open} onClose={onClose} title="Ödeme al" size="lg">
      <div className="grid sm:grid-cols-2 gap-5">
        <div className="space-y-4">
          <div className="rounded-2xl bg-surface-3 p-4">
            <p className="text-sm text-ink-mute">Kalan tutar</p>
            <p className="text-4xl font-extrabold tracking-tight">{tl(remaining)}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(PAYMENT_METHODS) as PaymentMethod[]).map((m) => {
              const Icon = m === "CASH" ? Banknote : CreditCard;
              return (
                <button
                  key={m}
                  onClick={() => setMethod(m)}
                  className={cx(
                    "h-20 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 font-semibold transition",
                    method === m ? "border-brand-500 bg-brand-500/10 text-brand-700 dark:text-brand-300" : "border-line",
                  )}
                >
                  <Icon className="size-6" />
                  {PAYMENT_METHODS[m]}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            {quick.map((v, i) => (
              <button key={i} onClick={() => setEntry(String(v).replace(".", ","))} className="h-10 px-3 rounded-xl bg-surface-3 text-sm font-semibold hover:bg-line">
                {i === 0 ? "Tam tutar" : tl(v)}
              </button>
            ))}
          </div>
          <div className="rounded-2xl border border-line p-4 space-y-1">
            <div className="flex justify-between text-sm"><span className="text-ink-mute">Alınan</span><span className="font-bold text-lg">{tl(amount || 0)}</span></div>
            {method === "CASH" && change > 0 && (
              <div className="flex justify-between text-sm"><span className="text-ink-mute">Para üstü</span><span className="font-bold text-lg text-emerald-600">{tl(change)}</span></div>
            )}
            {partial && amount > 0 && <p className="text-xs text-amber-600 dark:text-amber-400">Parçalı ödeme: kalan {tl(remaining - amount)} hesapta açık kalır.</p>}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-3 gap-2 flex-1">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "del"].map((k) => (
              <button key={k} onClick={() => press(k)} className="h-14 sm:h-16 rounded-xl bg-surface-3 text-2xl font-bold active:bg-line grid place-items-center">
                {k === "del" ? <Delete className="size-6" /> : k}
              </button>
            ))}
          </div>
          <Button size="xl" variant="success" loading={busy} disabled={!amount || amount <= 0} onClick={() => onPay(method, amount)}>
            {partial ? `${tl(amount)} al` : "Ödemeyi tamamla"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
