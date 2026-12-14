"use client";

import { useRef, type ReactNode } from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fx } from "@/components/ui/fx";
import { useLocale } from "@/i18n/locale-context";

/**
 * A modal dialog. Radix traps focus, closes on Escape and returns focus to the
 * trigger. The panel is centred on desktop and a full-width sheet on phones.
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
  initialFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  /** Element to focus on open, instead of the first focusable one. Returns null to keep the default. */
  initialFocus?: () => HTMLElement | null | undefined;
}) {
  const { t } = useLocale();
  // The control that had focus when the dialog opened. Radix only returns focus to a
  // `Dialog.Trigger`, and the dialogs here are opened by state, so this does it.
  const returnFocus = useRef<HTMLElement | null>(null);
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-black/40 motion-safe:animate-in motion-safe:fade-in fx:animate-fade-in fx:data-[state=closed]:animate-fade-out fx:backdrop-blur-[2px]" />
        <RadixDialog.Content
          onOpenAutoFocus={(event) => {
            returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            const target = initialFocus?.();
            if (target) {
              event.preventDefault();
              target.focus();
            }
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
            // One column that can shrink: a long unbroken word (a file name) wraps inside the sheet instead of widening it.
            "fixed z-50 grid min-w-0 grid-cols-[minmax(0,1fr)] max-h-[85dvh] w-full gap-4 overflow-y-auto bg-card p-5 text-text shadow-xl",
            "inset-x-0 bottom-0 rounded-t-card pb-[max(1.25rem,env(safe-area-inset-bottom))]",
            // Centred with auto margins, not a translate: a transform here would make every fixed child (the PDF viewer's full
            // screen) sit inside this panel instead of covering the screen.
            "sm:inset-0 sm:m-auto sm:h-fit sm:rounded-card",
            "fx:data-[state=open]:max-sm:animate-rise-in fx:data-[state=open]:sm:animate-grow-in fx:data-[state=closed]:animate-fade-out",
            // The default width, unless the caller sets its own: cn does not resolve two max-widths, so both would be on the sheet and
            // the one Tailwind emits later would win, whatever was asked for.
            className?.includes("max-w-") ? null : "sm:max-w-md",
            className,
          )}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-1">
              <RadixDialog.Title className="text-section font-semibold">{title}</RadixDialog.Title>
              {description ? (
                <RadixDialog.Description className="text-body text-muted [overflow-wrap:anywhere]">
                  {description}
                </RadixDialog.Description>
              ) : null}
            </div>
            <RadixDialog.Close
              aria-label={t("common.actions.close")}
              className={cn(
                "inline-flex size-11 shrink-0 items-center justify-center rounded-control hover:bg-bg",
                fx.transition,
                fx.tint,
                fx.pressIcon,
              )}
            >
              <X aria-hidden="true" className="size-5" />
            </RadixDialog.Close>
          </div>
          {children}
          {footer ? <div className="flex flex-wrap justify-end gap-2">{footer}</div> : null}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
