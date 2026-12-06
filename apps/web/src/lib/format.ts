export const tl = (n: number | string | null | undefined) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 2 }).format(Number(n ?? 0));

export const qty = (n: number | string, unit?: string) =>
  `${new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 }).format(Number(n))}${unit ? " " + unit : ""}`;

export const dateTime = (d: string | Date) =>
  new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short" }).format(new Date(d));

export const time = (d: string | Date) => new Intl.DateTimeFormat("tr-TR", { timeStyle: "short" }).format(new Date(d));

export function minutesSince(d: string | Date) {
  return Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 60000));
}

export function durationLabel(d: string | Date) {
  const m = minutesSince(d);
  return m < 60 ? `${m} dk` : `${Math.floor(m / 60)} sa ${m % 60} dk`;
}

/** Görseli istemcide küçültüp JPEG data URL'e çevirir (sunucuda depolama gerekmez). */
export function resizeImage(file: File, max = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL("image/jpeg", 0.82));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
