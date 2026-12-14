"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Link2, Send, Share2 } from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { siteUrl } from "@/lib/config";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/components/ui/cn";
import { shareLinks, shareTarget } from "@/components/content/blog/blog-links";
import { FacebookIcon, LinkedInIcon, WhatsAppIcon } from "@/components/shell/social-icons";
import type { BlogKind } from "@/lib/api/content/blog";

/**
 * The share menu of a post (blog and materials plan, 3.3). A video shares its YouTube link; an article shares its page. Facebook,
 * WhatsApp, X, LinkedIn and Telegram open their own share pages; "Copy link" copies the address; "More apps" opens the phone's
 * own share sheet where the phone has one, which reaches Instagram, Messenger and the other installed apps.
 */
export function ShareMenu({ kind, id, title, youtubeId }: { kind: BlogKind; id: string; title: string; youtubeId: string | null }) {
  const { t } = useLocale();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const canShareNative = typeof navigator !== "undefined" && typeof navigator.share === "function";

  // Closes when the visitor clicks elsewhere or presses Escape.
  useEffect(() => {
    if (!open) return;
    function onDown(event: MouseEvent) {
      if (wrap.current && !wrap.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function url(): string {
    const base = siteUrl || (typeof window !== "undefined" ? window.location.origin : "");
    return shareTarget(kind, id, youtubeId, base);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url());
      toast({ title: t("blog.shareCopied"), tone: "ok" });
    } catch {
      toast({ title: t("blog.shareCopy"), tone: "danger" });
    }
    setOpen(false);
  }

  async function more() {
    setOpen(false);
    try {
      await navigator.share({ title, url: url() });
    } catch {
      // The visitor closed the sheet, or the phone refused: nothing to report.
    }
  }

  const links = shareLinks(url(), title);
  const items: { key: string; label: string; href?: string; icon: React.ReactNode; onClick?: () => void }[] = [
    { key: "facebook", label: t("blog.shareFacebook"), href: links.facebook, icon: <FacebookIcon className="size-4" /> },
    { key: "whatsapp", label: t("blog.shareWhatsApp"), href: links.whatsapp, icon: <WhatsAppIcon className="size-4" /> },
    { key: "x", label: t("blog.shareX"), href: links.x, icon: <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg> },
    { key: "linkedin", label: t("blog.shareLinkedIn"), href: links.linkedin, icon: <LinkedInIcon className="size-4" /> },
    { key: "telegram", label: t("blog.shareTelegram"), href: links.telegram, icon: <Send className="size-4" /> },
    { key: "copy", label: t("blog.shareCopy"), onClick: copy, icon: <Link2 className="size-4" /> },
  ];
  if (canShareNative) {
    items.push({ key: "more", label: t("blog.shareMore"), onClick: more, icon: <Share2 className="size-4" /> });
  }

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-card px-4 text-label font-semibold text-text fx-transition duration-200 hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <Share2 aria-hidden="true" className="size-4" />
        {t("blog.share")}
      </button>
      {open ? (
        <ul
          id={menuId}
          role="menu"
          aria-label={t("blog.share")}
          className="absolute end-0 bottom-full z-20 mb-2 grid w-56 gap-1 rounded-card border border-border bg-card p-2 shadow-elev-3"
        >
          {items.map((item) => (
            <li key={item.key} role="none">
              {item.href ? (
                <a
                  role="menuitem"
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className={rowClass}
                >
                  {item.icon}
                  {item.label}
                </a>
              ) : (
                <button type="button" role="menuitem" onClick={item.onClick} className={cn(rowClass, "w-full text-start")}>
                  {item.icon}
                  {item.label}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const rowClass =
  "flex min-h-10 items-center gap-3 rounded-lg px-3 text-meta font-semibold text-text hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent";
