"use client";

import { useQuery } from "@tanstack/react-query";
import { BookCover } from "@/components/shop/kit/book-cover";
import { shopKeys } from "@/lib/api/shop/keys";
import { loadStaffFile } from "@/lib/api/shop/admin-catalog";

/**
 * A staff picture's address as an object URL. Staff files need the sign-in token, so a plain `<img src>` would not load them: the
 * file is fetched once and shown from memory. Covers carry a version in their address, so a new cover is fetched as a new file.
 */
export function useStaffImageUrl(path: string | null | undefined): string | null {
  const image = useQuery({
    queryKey: shopKeys.staffItem("file", path ?? ""),
    enabled: Boolean(path),
    staleTime: Infinity,
    retry: 1,
    queryFn: async () => URL.createObjectURL(await loadStaffFile(path ?? "")),
  });
  return image.data ?? null;
}

/** A book's cover for staff screens: the kit cover, fed from the protected picture (or drawn when there is none). */
export function StaffCover({
  path,
  title,
  writers,
  className,
}: {
  path?: string | null;
  title: string;
  writers?: string;
  className?: string;
}) {
  const url = useStaffImageUrl(path);
  return <BookCover src={url} title={title} writers={writers} className={className} />;
}

/** Saves a downloaded file the way a link would. */
export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
