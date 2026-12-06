import type { Category, Product } from "../lib/types";
import { imgUrl } from "../lib/api";
import { tl } from "../lib/format";

export function ProductTile({ p, cat, count, onClick }: { p: Product; cat?: Category; count?: number; onClick: () => void }) {
  const src = imgUrl(p.id, p.imageVersion);
  const color = cat?.color ?? "#f26b1d";
  return (
    <button
      onClick={onClick}
      className="group relative flex flex-col text-left rounded-2xl bg-surface border border-line overflow-hidden shadow-soft active:scale-[.96] transition select-none"
    >
      <div className="aspect-[4/3] w-full relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${color}26, ${color}0d)` }}>
        {src ? (
          <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
        ) : (
          <div className="absolute inset-0 grid place-items-center">
            <span className="text-4xl drop-shadow-sm">{cat?.icon ?? ""}</span>
            {!cat?.icon && <span className="text-3xl font-black" style={{ color }}>{p.name.slice(0, 2).toLocaleUpperCase("tr-TR")}</span>}
          </div>
        )}
        {!!count && (
          <span className="absolute top-2 right-2 min-w-7 h-7 px-2 rounded-full bg-brand-500 text-white text-sm font-bold grid place-items-center shadow-lg animate-pop">
            {count}
          </span>
        )}
      </div>
      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1">
        <span className="font-semibold text-[13px] sm:text-sm leading-tight line-clamp-2">{p.name}</span>
        <span className="font-bold text-brand-600 dark:text-brand-400 text-sm">{tl(p.price)}</span>
      </div>
    </button>
  );
}
