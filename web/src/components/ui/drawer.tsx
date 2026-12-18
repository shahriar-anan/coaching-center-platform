"use client";

import { useRef, type ReactNode } from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { IconButton } from "@/components/ui/icon-button";
import { useLocale } from "@/i18n/locale-context";

/**
 * A full-height panel that slides in from one edge of the screen, for phone menus and filter lists. It uses Radix Dialog,
 * so it traps focus, closes on Escape and returns focus to the control that had it when it opened, as `Dialog` does.
 */
export function Drawer({
  open,
  onOpenChange,
  title,
  side = "end",
  children,
  footer,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** The edge the panel comes from: the start edge or the end edge of the screen. */
  side?: "start" | "end";
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const { t } = useLocale();
  // The control that had focus when the drawer opened, so focus can go back to it on close.
  const returnFocus = useRef<HTMLElement | null>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-black/40 fx:animate-fade-in fx:data-[state=closed]:animate-fade-out fx:backdrop-blur-[2px]" />
        <RadixDialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={() => {
            returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            const previous = returnFocus.current;
            returnFocus.current = null;
            if (previous) {
              event.preventDefault();
              previous.focus();
            }
          }}
          className={cn(
            "fixed inset-y-0 z-50 flex w-[min(20rem,85vw)] flex-col bg-card text-text shadow-elev-3",
            side === "start"
              ? "start-0 fx:animate-slide-in-start fx:data-[state=closed]:animate-slide-out-start"
              : "end-0 fx:animate-slide-in-end fx:data-[state=closed]:animate-slide-out-end",
            className,
          )}
        >
          <div className="flex items-center justify-between gap-3 p-4 pb-2">
            <RadixDialog.Title className="text-section font-semibold">{title}</RadixDialog.Title>
            <RadixDialog.Close asChild>
              <IconButton label={t("common.actions.close")} icon={<X aria-hidden="true" className="size-5" />} />
            </RadixDialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{children}</div>
          {footer ? (
            <div className="border-t border-border px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>
          ) : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
