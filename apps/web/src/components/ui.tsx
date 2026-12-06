import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg" | "xl";
  loading?: boolean;
  icon?: ReactNode;
};
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button(
  { variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition active:scale-[.97] disabled:opacity-50 disabled:pointer-events-none select-none",
        size === "sm" && "h-9 px-3 text-sm",
        size === "md" && "h-11 px-4 text-sm",
        size === "lg" && "h-14 px-5 text-base",
        size === "xl" && "h-16 px-6 text-lg",
        variant === "primary" && "bg-brand-500 text-white hover:bg-brand-600 shadow-sm shadow-brand-500/30",
        variant === "secondary" && "bg-surface-3 text-ink hover:bg-line",
        variant === "ghost" && "text-ink-soft hover:bg-surface-3",
        variant === "danger" && "bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20",
        variant === "success" && "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm shadow-emerald-600/30",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }>(
  function Input({ label, hint, className, ...rest }, ref) {
    return (
      <label className={cx("block", className)}>
        {label && <span className="label">{label}</span>}
        <input ref={ref} className="input" {...rest} />
        {hint && <span className="text-xs text-ink-mute mt-1 block">{hint}</span>}
      </label>
    );
  },
);

export function Select({ label, className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className={cx("block", className)}>
      {label && <span className="label">{label}</span>}
      <select className="input appearance-none bg-[length:16px] bg-no-repeat bg-[right_12px_center] pr-9" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23999' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...rest}>
        {children}
      </select>
    </label>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex items-start gap-3 text-left w-full py-1">
      <span className={cx("mt-0.5 relative inline-flex h-6 w-11 shrink-0 rounded-full transition", checked ? "bg-brand-500" : "bg-line")}>
        <span className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", checked ? "left-[22px]" : "left-0.5")} />
      </span>
      <span>
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-xs text-ink-mute">{hint}</span>}
      </span>
    </button>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "green" | "red" | "blue" | "amber" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        tone === "neutral" && "bg-surface-3 text-ink-soft",
        tone === "brand" && "bg-brand-500/15 text-brand-700 dark:text-brand-300",
        tone === "green" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
        tone === "red" && "bg-red-500/15 text-red-700 dark:text-red-300",
        tone === "blue" && "bg-sky-500/15 text-sky-700 dark:text-sky-300",
        tone === "amber" && "bg-amber-500/15 text-amber-700 dark:text-amber-300",
      )}
    >
      {children}
    </span>
  );
}

/** Mobilde alttan açılan, masaüstünde ortada duran pencere. side="right" çekmece olur. */
export function Modal({
  open, onClose, title, children, footer, size = "md", side,
}: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl"; side?: "right" }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", h);
    return () => removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className={cx("fixed inset-0 z-50 flex", side === "right" ? "justify-end" : "items-end sm:items-center justify-center sm:p-4")}>
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cx(
          "relative bg-surface flex flex-col max-h-[92dvh] w-full animate-pop shadow-2xl",
          side === "right" ? "h-full max-h-none sm:max-w-xl" : "rounded-t-2xl sm:rounded-2xl",
          !side && size === "sm" && "sm:max-w-sm",
          !side && size === "md" && "sm:max-w-lg",
          !side && size === "lg" && "sm:max-w-2xl",
          !side && size === "xl" && "sm:max-w-4xl",
        )}
      >
        {title !== undefined && (
          <div className="flex items-center justify-between gap-3 px-5 h-16 border-b border-line shrink-0">
            <h2 className="text-lg font-bold truncate">{title}</h2>
            <button onClick={onClose} className="size-10 -mr-2 grid place-items-center rounded-xl hover:bg-surface-3" aria-label="Kapat">
              <X className="size-5" />
            </button>
          </div>
        )}
        <div className="overflow-y-auto scroll-thin p-5 flex-1">{children}</div>
        {footer && <div className="px-5 py-4 border-t border-line shrink-0 flex gap-2 justify-end pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="text-ink-mute text-sm mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-6">
      {icon && <div className="size-14 rounded-2xl bg-surface-3 grid place-items-center text-ink-mute mb-4">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {text && <p className="text-sm text-ink-mute mt-1 max-w-sm">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cx("inline-flex p-1 rounded-xl bg-surface-3 gap-1 overflow-x-auto no-scrollbar", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx("h-9 px-3.5 rounded-lg text-sm font-semibold whitespace-nowrap transition", value === o.value ? "bg-surface shadow-sm text-ink" : "text-ink-mute hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="grid place-items-center py-20 text-ink-mute">
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}
