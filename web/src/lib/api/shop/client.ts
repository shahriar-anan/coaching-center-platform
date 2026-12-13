"use client";

import { apiRequest } from "@/lib/api/client";
import { ApiError, errorMessageKey } from "@/lib/api/errors";
import { apiUrl } from "@/lib/config";
import { useLocale } from "@/i18n/locale-context";

/** A bookstore API call; `apiRequest` adds the signed-in token when there is one, so public pages get the student's price too. */
export const shopRequest = apiRequest;

/** A picture or file address from the API: the API's own paths go to the API. */
export function shopSrc(url: string): string {
  return url.startsWith("/") ? apiUrl(url) : url;
}

/** The text of a failed bookstore call: a refusal arrives as a key under shopErrors (contracts section 2). */
export function useShopErrorText() {
  const { t } = useLocale();
  return (error: unknown): string => {
    if (error instanceof ApiError) {
      if (error.message.startsWith("shopErrors.")) return t(error.message);
      return t(errorMessageKey(error.code));
    }
    return t("shopErrors.generic");
  };
}
