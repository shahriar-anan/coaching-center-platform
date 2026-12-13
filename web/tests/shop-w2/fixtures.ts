/** The delivery info the public API gives (contracts 3.1, ShopInfo), with the defaults of contracts section 4. */
export const shopInfo = {
  insideFee: 60,
  outsideFee: 120,
  freeFrom: null,
  insideDaysEn: "1–2 days",
  insideDaysBn: "১–২ দিন",
  outsideDaysEn: "2–4 days",
  outsideDaysBn: "২–৪ দিন",
  codEnabled: true,
  codAdvance: true,
  pickupEnabled: true,
  pickupAddressEn: "Binodpur Bazar, Motihar, Rajshahi",
  pickupAddressBn: "বিনোদপুর বাজার, মতিহার, রাজশাহী",
  pickupHoursEn: "10 AM – 6 PM",
  pickupHoursBn: "সকাল ১০টা – সন্ধ্যা ৬টা",
  reviewsEnabled: true,
  reviewsOnCards: true,
};

/** A quote for one book, with the delivery fee of the kind asked for (PICKUP has no fee). */
export function quoteFor(deliveryKind: string | null) {
  const fee = deliveryKind === "INSIDE" ? 60 : deliveryKind === "OUTSIDE" ? 120 : deliveryKind === "PICKUP" ? 0 : null;
  const subtotal = 560;
  return {
    lines: [{ bookId: "b1", title: "Civil Procedure", unitPrice: 560, listPrice: 650, qty: 1, lineTotal: 560, problem: null }],
    subtotal,
    listTotal: 650,
    deliveryFee: fee,
    freeFrom: null,
    total: subtotal + (fee ?? 0),
    codAllowed: true,
    pickupAllowed: true,
    codBlockedReason: null,
  };
}

export const savedAddress = {
  recipientName: "Sample Student",
  phone: "+8801700000000",
  district: "Rajshahi",
  area: "Shaheb Bazar",
  addressLine: "House 1, Road 1",
};
