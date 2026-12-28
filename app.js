(() => {
"use strict";

/* مفتاح التخزين نفسه كما كان، حتى تبقى بيانات الجهاز الحالي */
const KEY = "deerty_driver_accounts_v2";

const DEFAULT_ITEMS = [
  { id: "base_001", name: "ربع دجاج رز شعبي", price: 8.50 },
  { id: "base_002", name: "ربع دجاج رز بشاور", price: 9 },
  { id: "base_022", name: "ربع مضغوط", price: 9 },
  { id: "base_012", name: "نص دجاج رز شعبي", price: 17 },
  { id: "base_003", name: "نص مضغوط", price: 18 },
  { id: "base_004", name: "نص دجاج رز بشاور", price: 18 },
  { id: "base_013", name: "نفر رز سادة", price: 8 },
  { id: "base_005", name: "ببسي صغير", price: 3 },
  { id: "base_006", name: "ببسي وسط", price: 5 },
  { id: "base_007", name: "ببسي كبير", price: 9 },
  { id: "base_0153", name: "كرتون ماء كاسات", price: 8 },
  { id: "base_014", name: "زبادي", price: 2 },
  { id: "base_008", name: "مشكل خضار", price: 8 },
  { id: "base_009", name: "مشكل فرن", price: 8 },
  { id: "base_010", name: "مسقع", price: 10 },
  { id: "base_011", name: "لبن وسط", price: 7 }
];

/* تصحيح إملائي للأسماء القديمة فقط، دون لمس السعر أو الحالة */
const NAME_FIXES = {
  "ربع مظغوط": "ربع مضغوط",
  "نفررز ساده": "نفر رز سادة",
  "كرتون ماءكاسات": "كرتون ماء كاسات"
};

const $ = id => document.getElementById(id);
/* ربط آمن: غياب أي عنصر (اختلاط نسخة index قديمة مع app جديد) لا يوقف بقية الأزرار */
const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const money = n => `${Number(n || 0).toLocaleString("en-US", {
  minimumFractionDigits: 2, maximumFractionDigits: 2
})} ر.س`;
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));
const normName = s => String(s || "").trim().replace(/\s+/g, " ").toLowerCase();

function defaultDB() {
  return {
    drivers: [],
    items: DEFAULT_ITEMS.map(i => ({ ...i, inactive: false, isDefault: true })),
    invoices: [],
    dayStarted: today(),
    baseItemsSeeded: true,
    nextInvoiceNumber: 1,
    adminPinHash: ""
  };
}

function sanitizeDB(x) {
  if (!x || !Array.isArray(x.drivers) || !Array.isArray(x.items) || !Array.isArray(x.invoices)) return null;
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const drivers = x.drivers.filter(d => d && d.id && d.name).map(d => ({
    id: String(d.id), name: String(d.name).trim(), phone: String(d.phone || ""), inactive: !!d.inactive
  }));
  const items = x.items.filter(i => i && i.id && i.name).map(i => {
    let name = String(i.name).trim().replace(/\s+/g, " ");
    if (NAME_FIXES[name]) name = NAME_FIXES[name];
    return { id: String(i.id), name, price: Math.max(0, num(i.price)), inactive: !!i.inactive, isDefault: !!i.isDefault };
  });
  const invoices = x.invoices.filter(v => v && v.id && Array.isArray(v.items)).map(v => ({
    id: String(v.id),
    number: String(v.number || ""),
    date: /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? v.date : today(),
    driverId: String(v.driverId || ""),
    items: v.items.filter(l => l && l.name).map(l => ({
      itemId: String(l.itemId || ""), name: String(l.name).trim(),
      price: Math.max(0, num(l.price)), qty: Math.max(0, Math.round(num(l.qty)))
    })).filter(l => l.qty > 0),
    notes: String(v.notes || ""), customerPhone: String(v.customerPhone || ""),
    createdAt: num(v.createdAt) || Date.now(),
    updatedAt: num(v.updatedAt) || num(v.createdAt) || Date.now(),
    archived: !!v.archived, cancelled: !!v.cancelled
  }));
  /* الترقيم الجديد DF-000001: نتجاهل أرقام النظام القديم (DF- وبعدها 8 أرقام من الوقت)
     حتى لا يبدأ الترقيم من رقم ضخم، ونصلح أي قيمة ضخمة حُفظت قبل هذا الإصلاح */
  let next = 1;
  const storedNext = Math.round(num(x.nextInvoiceNumber));
  if (storedNext >= 1 && storedNext <= 999999) next = storedNext;
  for (const inv of invoices) {
    const m = String(inv.number).trim().match(/^DF-(\d{1,6})$/);
    if (m) next = Math.max(next, Number(m[1]) + 1);
  }
  return {
    drivers, items, invoices,
