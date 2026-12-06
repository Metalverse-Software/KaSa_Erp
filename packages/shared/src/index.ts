/** Yetki kodları. Roller bu kodların listesini taşır. */
export const PERMISSIONS = {
  "pos.sell": "Satış yapma (kasiyer ekranı)",
  "pos.discount": "İndirim uygulama",
  "pos.cancel": "Sipariş / kalem iptali",
  "kitchen.view": "Mutfak ekranı",
  "tables.manage": "Masa ve bölge yönetimi",
  "products.manage": "Ürün, kategori ve reçete yönetimi",
  "stock.manage": "Stok giriş, sayım ve üretim",
  "finance.view": "Raporları görme",
  "finance.manage": "Gelir / gider kaydı",
  "users.manage": "Kullanıcı ve rol yönetimi",
  "settings.manage": "Firma ayarları",
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

/** Yeni firmada otomatik açılan roller. */
export const DEFAULT_ROLES: { name: string; permissions: Permission[] }[] = [
  { name: "Yönetici", permissions: ALL_PERMISSIONS },
  { name: "Kasiyer", permissions: ["pos.sell", "pos.discount", "kitchen.view"] },
  { name: "Garson", permissions: ["pos.sell"] },
  { name: "Mutfak", permissions: ["kitchen.view"] },
];

export const PRODUCT_TYPES = {
  SALE: "Satış ürünü",
  SEMI: "Yarı mamul",
  RAW: "Hammadde",
} as const;
export type ProductType = keyof typeof PRODUCT_TYPES;

export const UNITS = ["adet", "kg", "gr", "lt", "ml", "porsiyon"] as const;
export type Unit = (typeof UNITS)[number];

export const BUSINESS_TYPES = {
  RESTAURANT: "Cafe / Restoran",
  RETAIL: "Hazır giyim / Mağaza",
} as const;
export type BusinessType = keyof typeof BUSINESS_TYPES;

export const PAYMENT_METHODS = { CASH: "Nakit", CARD: "Kredi kartı" } as const;
export type PaymentMethod = keyof typeof PAYMENT_METHODS;

export const ITEM_STATUS = {
  NEW: "Yeni",
  PREPARING: "Hazırlanıyor",
  READY: "Hazır",
  SERVED: "Servis edildi",
} as const;
export type ItemStatus = keyof typeof ITEM_STATUS;

export function formatTL(n: number | string): string {
  return new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(Number(n));
}
