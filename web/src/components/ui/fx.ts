/**
 * Shared hover, press and focus effects (UI overhaul, docs/ui-overhaul/PATTERNS.md). Every class is under the fx: variant,
 * so none shows inside an element marked data-calm: the exam paper keeps its look. Join them with cn().
 */
export const fx = {
  /** Animates colour, border, shadow, opacity and movement; put it on every element that uses another effect here. */
  transition: "fx-transition",
  /** Pressed: buttons, cards and rows shrink to 97 %. */
  press: "fx:active:scale-97",
  /** Pressed: square icon buttons shrink to 92 %. */
  pressIcon: "fx:active:scale-92",
  /** Primary buttons: up 1 px with a deeper shadow on hover. */
  liftButton: "fx:hover:-translate-y-px fx:hover:shadow-elev-2",
  /** Student-site link cards: up 4 px with a deeper shadow on hover. */
  liftCard: "fx:hover:-translate-y-1 fx:hover:shadow-elev-2",
  /** Admin cards: up 2 px with a deeper shadow on hover. */
  liftCardStaff: "fx:hover:-translate-y-0.5 fx:hover:shadow-elev-2",
  /** A soft accent tint on hover: rows, menu items, ghost buttons. */
  tint: "fx:hover:bg-accent/10",
  /** The border turns accent on hover; the element needs a border at rest. */
  borderAccent: "fx:hover:border-accent",
  /** On an arrow or chevron inside a `group` parent: slides 4 px towards the end when the parent is hovered. */
  arrowSlide: "fx-transition fx:group-hover:translate-x-1",
  /** On an icon inside a `group` parent: turns accent when the parent is hovered. */
  iconAccent: "fx-transition fx:group-hover:text-text-accent",
  /** A 3 px accent bar that grows on the start edge on hover. */
  rowBar:
    "fx:relative fx:before:absolute fx:before:inset-y-2 fx:before:start-0 fx:before:w-[3px] fx:before:rounded-full fx:before:bg-accent fx:before:scale-y-0 fx:before:transition-[scale] fx:before:duration-200 fx:hover:before:scale-y-100",
  /** The same bar, always shown: the current or selected row. Use instead of rowBar, not with it. */
  rowBarOn:
    "fx:relative fx:before:absolute fx:before:inset-y-2 fx:before:start-0 fx:before:w-[3px] fx:before:rounded-full fx:before:bg-accent",
  /** Text fields: a soft accent ring while focused. */
  focusHalo: "fx:focus:shadow-halo",
  /** The frame of a cover image (also give it `group`, or put it inside one): clips the zoom. */
  zoomFrame: "fx:overflow-hidden",
  /** The cover image: zooms to 105 % when the nearest `group` is hovered. */
  zoomImage: "fx-transition duration-500 fx:group-hover:scale-105",
} as const;
