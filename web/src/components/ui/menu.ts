/** Shared look for drop-down menus and pop-overs (Radix DropdownMenu / Popover content and items). */
export const menuPanel =
  "z-50 rounded-card border border-border bg-card p-1 text-text shadow-elev-3 fx:data-[state=open]:animate-slide-down fx:data-[state=closed]:animate-fade-out";
export const menuItem =
  "flex min-h-10 cursor-pointer select-none items-center gap-2 rounded-control px-3 text-label outline-none fx-transition data-[highlighted]:bg-accent/10 data-[disabled]:pointer-events-none data-[disabled]:opacity-50";
export const menuSeparator = "my-1 h-px bg-border";
