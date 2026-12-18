/** The i18n key of a payment method's name. */
export function methodKey(method: string): string {
  return `shopOffline.method.${["CASH", "BKASH", "NAGAD", "CARD", "OTHER"].includes(method) ? method : "OTHER"}`;
}
