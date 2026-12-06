import { useEffect, useState } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";

type T = { id: number; text: string; kind: "ok" | "err" };
let push: (t: Omit<T, "id">) => void = () => {};

export const toast = {
  ok: (text: string) => push({ text, kind: "ok" }),
  err: (e: unknown) => push({ text: e instanceof Error ? e.message : String(e), kind: "err" }),
};

export function Toaster() {
  const [items, setItems] = useState<T[]>([]);
  useEffect(() => {
    push = (t) => {
      const id = Date.now() + Math.random();
      setItems((x) => [...x, { ...t, id }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3200);
    };
  }, []);
  return (
    <div className="fixed z-[60] top-4 left-1/2 -translate-x-1/2 flex flex-col gap-2 w-[min(92vw,420px)] pointer-events-none">
      {items.map((t) => (
        <div key={t.id} className="animate-pop flex items-center gap-3 rounded-xl bg-ink text-surface px-4 py-3 shadow-xl text-sm font-medium">
          {t.kind === "ok" ? <CheckCircle2 className="size-5 text-emerald-400 shrink-0" /> : <AlertCircle className="size-5 text-red-400 shrink-0" />}
          {t.text}
        </div>
      ))}
    </div>
  );
}
