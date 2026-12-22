"use client";

import { useEffect, useState } from "react";
import { loadStaffStoryPhoto } from "@/lib/api/content/success-stories";

/** A staff photo path as an object URL (the photo needs the sign-in token). Null while loading, without a photo or on failure. */
export function useStaffPhotoUrl(path: string | null | undefined): string | null {
  // Kept with the path it belongs to, so a changed or removed path shows nothing until its own photo is in.
  const [loaded, setLoaded] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let made: string | null = null;
    let live = true;
    loadStaffStoryPhoto(path)
      .then((blob) => {
        if (!live) return;
        made = URL.createObjectURL(blob);
        setLoaded({ path, url: made });
      })
      .catch(() => undefined);
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path]);
  return path && loaded?.path === path ? loaded.url : null;
}
