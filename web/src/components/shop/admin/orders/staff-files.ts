"use client";

import { apiBlob, apiFile } from "@/lib/api/client";

/**
 * Opens a staff PDF (an invoice, a slip, a print sheet) in a new tab. The file needs the signed-in token, so it is fetched here and
 * shown from an object address. The tab opens at once, so a phone browser does not block it (as the receipt link does).
 */
export async function openStaffPdf(path: string): Promise<void> {
  const tab = typeof window !== "undefined" ? window.open("about:blank", "_blank") : null;
  try {
    const blob = await apiBlob(path);
    const url = URL.createObjectURL(blob);
    if (tab) {
      tab.location.href = url;
    } else {
      window.location.href = url;
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
  } catch (error) {
    tab?.close();
    throw error;
  }
}

/** Saves an authorised file (the orders CSV) to the device under the name the server gives, or `fallbackName`. */
export async function downloadStaffFile(path: string, fallbackName: string): Promise<void> {
  const { blob, fileName } = await apiFile(path);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName ?? fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
