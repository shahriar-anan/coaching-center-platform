"use client";

/** Placeholder from the foundation. The owning agent replaces the body and keeps the props (it may add optional ones). */
export type AddToCartProps = {
  item: { kind: "BOOK" | "SET"; id: string };
  available: boolean;
  maxQty?: number;
  variant: "card" | "page" | "bar";
};

export function AddToCart(props: AddToCartProps) {
  void props;
  return null;
}
