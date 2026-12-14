import { useEffect } from "react";

/** Puts a loaded record's name in the tab title; a page that only knows the name after loading has no other way to. */
export function useTabTitle(title: string | null | undefined) {
  useEffect(() => {
    if (title) document.title = `${title} · SYMAM LAW`;
  }, [title]);
}
