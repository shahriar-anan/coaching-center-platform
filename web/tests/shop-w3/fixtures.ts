import type { Courier, ShopSettings, StaffOrder, StaffOrderRow } from "@/lib/api/shop/types";

/** Invented sample data in the shape of docs/bookstore/orchestration/samples (example.com addresses, no real people). */

export const courier: Courier = {
  id: "c-1",
  name: "Sample Courier",
  trackingUrl: "https://example.com/track/{code}",
  active: true,
  position: 0,
};

export function orderRow(overrides: Partial<StaffOrderRow> = {}): StaffOrderRow {
  return {
    id: "o-1",
    orderNo: "BK-000001",
    createdAt: "2026-12-10T05:00:00Z",
    status: "PLACED",
    buyerName: "Sample Student",
    phone: "+8801700000000",
    district: "Rajshahi",
    deliveryKind: "INSIDE",
    paymentKind: "COD",
    total: 1670,
    due: 1670,
    itemCount: 2,
    phoneConfirmed: false,
    risky: false,
    ...overrides,
  };
}

export function staffOrder(overrides: Partial<StaffOrder> = {}): StaffOrder {
  return {
    ...orderRow({ id: "o-1", orderNo: "BK-000042" }),
    lines: [{ bookId: "b-1", title: "Sample Book", unitPrice: 560, listPrice: 650, qty: 1, lineTotal: 560 }],
    address: {
      recipientName: "Sample Student",
      phone: "+8801700000000",
      district: "Rajshahi",
      area: "Shaheb Bazar",
      addressLine: "House 1, Road 1",
    },
    subtotal: 560,
    listTotal: 650,
    deliveryFee: 60,
    paid: 0,
    events: [{ kind: "CREATED", status: "PLACED", at: "2026-12-10T05:00:00Z", byName: "Sample Student" }],
    nextActions: [],
    returns: [],
    returnable: [],
    paidOnline: 0,
    buyer: { userId: "u-1", name: "Sample Student", orders: 1, delivered: 0, returned: 0, cancelled: 0, codBlocked: false },
    ...overrides,
  };
}

export const settingsBody: ShopSettings = {
  insideFee: 60,
  outsideFee: 120,
  insideDaysEn: "1–2 days",
  insideDaysBn: "১–২ দিন",
  outsideDaysEn: "2–4 days",
  outsideDaysBn: "২–৪ দিন",
  codEnabled: true,
  codAdvance: true,
  codMaxOpen: 2,
  codBlockAfterReturns: 2,
  pickupEnabled: true,
  pickupAddressEn: "Binodpur Bazar, Motihar, Rajshahi",
  pickupAddressBn: "বিনোদপুর বাজার, মতিহার, রাজশাহী",
  pickupHoursEn: "10 AM – 6 PM",
  pickupHoursBn: "সকাল ১০টা – সন্ধ্যা ৬টা",
  orderPrefix: "BK",
  invoiceFooterEn: "",
  invoiceFooterBn: "",
  lowStockDefault: 3,
  newDays: 30,
  bestCount: 10,
  studentPriceEnabled: false,
  reviewsEnabled: true,
  reviewsWho: "BUYERS",
  reviewsModeration: "APPROVE_FIRST",
  reviewsText: true,
  reviewsOnCards: true,
  homepageRow: false,
  slipSenderName: "SYMAM LAW Bookstore",
  slipSenderPhone: "",
  slipSenderAddress: "Binodpur Bazar, Motihar, Rajshahi",
  refundPolicyEn: "",
  refundPolicyBn: "",
};
