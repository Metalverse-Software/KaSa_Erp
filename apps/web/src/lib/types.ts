import type { BusinessType, ProductType } from "@kasa/shared";

export type Me = {
  token: string;
  user: { id: string; name: string; email: string; isOwner: boolean; role: string };
  permissions: string[];
  tenant: { id: string; name: string; slug: string; businessType: BusinessType; phone?: string | null; address?: string | null; receiptNote?: string | null };
};

export type Category = { id: string; name: string; color: string; icon?: string | null; sortOrder: number };

export type Product = {
  id: string;
  categoryId: string | null;
  type: ProductType;
  name: string;
  description?: string | null;
  unit: string;
  price: string;
  cost: string;
  vatRate: number;
  barcode?: string | null;
  trackStock: boolean;
  stock: string;
  minStock: string;
  explodeRecipe: boolean;
  showInMenu: boolean;
  active: boolean;
  sortOrder: number;
  imageVersion: number;
  recipeCount: number;
  unitCost: number;
};

export type ProductDetail = Omit<Product, "recipeCount"> & {
  recipe: { componentId: string; quantity: string; lineCost: number; component: { name: string; unit: string; type: ProductType } }[];
  usedIn: { parent: { id: string; name: string } }[];
};

export type OrderItem = {
  id: string; productId: string; name: string; unitPrice: string; quantity: string; note?: string | null;
  status: "NEW" | "PREPARING" | "READY" | "SERVED" | "CANCELLED"; createdAt: string;
};

export type Order = {
  id: string; no: number; status: "OPEN" | "PAID" | "CANCELLED"; total: string; discount: string; note?: string | null;
  createdAt: string; closedAt?: string | null;
  table?: { id: string; name: string } | null;
  user?: { name: string } | null;
  items: OrderItem[];
  payments: { id: string; method: "CASH" | "CARD"; amount: string; createdAt: string }[];
};

export type Area = { id: string; name: string; sortOrder: number };
export type Table = {
  id: string; name: string; areaId: string | null; seats: number; sortOrder: number;
  openOrder: { id: string; total: string; createdAt: string; itemCount: number; paid: number } | null;
};
