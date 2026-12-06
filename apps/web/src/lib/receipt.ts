import type { Me, Order } from "./types";
import { dateTime, tl } from "./format";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Tarayıcının yazdırma penceresiyle 80 mm fiş basar. */
export function printReceipt(order: Order, tenant: Me["tenant"]) {
  const items = order.items.filter((i) => i.status !== "CANCELLED");
  const sub = items.reduce((s, i) => s + Number(i.unitPrice) * Number(i.quantity), 0);
  const row = (l: string, r: string, bold = false) =>
    `<div style="display:flex;justify-content:space-between;gap:8px;${bold ? "font-weight:700;font-size:14px" : ""}"><span>${l}</span><span style="white-space:nowrap">${r}</span></div>`;
  const hr = `<div style="border-top:1px dashed #000;margin:6px 0"></div>`;
  const methods = { CASH: "Nakit", CARD: "Kart" } as const;
  const html = `
    <div style="text-align:center;font-weight:700;font-size:16px">${esc(tenant.name)}</div>
    ${tenant.address ? `<div style="text-align:center">${esc(tenant.address)}</div>` : ""}
    ${tenant.phone ? `<div style="text-align:center">${esc(tenant.phone)}</div>` : ""}
    ${hr}
    ${row(`Fiş #${order.no}`, dateTime(order.closedAt ?? order.createdAt))}
    ${order.table ? row("Masa", esc(order.table.name)) : ""}
    ${order.user ? row("Personel", esc(order.user.name)) : ""}
    ${hr}
    ${items.map((i) => row(`${Number(i.quantity)} x ${esc(i.name)}`, tl(Number(i.unitPrice) * Number(i.quantity)))).join("")}
    ${hr}
    ${Number(order.discount) > 0 ? row("Ara toplam", tl(sub)) + row("İndirim", "-" + tl(order.discount)) : ""}
    ${row("TOPLAM", tl(order.total), true)}
    ${order.payments.map((p) => row(methods[p.method], tl(p.amount))).join("")}
    ${hr}
    <div style="text-align:center">${esc(tenant.receiptNote || "Teşekkür ederiz!")}</div>
    <div style="text-align:center;font-size:10px;margin-top:4px">Bilgi fişidir, mali değeri yoktur.</div>`;
  const el = document.getElementById("print-area")!;
  el.innerHTML = html;
  window.print();
}
