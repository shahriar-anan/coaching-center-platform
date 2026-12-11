"use client";

/**
 * The underline under a header link (UI overhaul, U3). It grows from the start on hover; the current page keeps it shown, so
 * the colour is not the only cue. Two strings, because a rest bar and a shown bar both set scale and cannot share one class list.
 */
/** A header link that is not the current page: the bar appears on hover. */
export const navBar =
  "relative fx-transition hover:text-text fx:after:absolute fx:after:inset-x-0 fx:after:-bottom-1.5 fx:after:h-0.5 fx:after:rounded-full fx:after:bg-accent fx:after:scale-x-0 fx:after:transition-[scale] fx:after:duration-200 fx:hover:after:scale-x-100";
/** The header link for the current page: the bar is always shown. */
export const navBarOn =
  "relative fx-transition text-text fx:after:absolute fx:after:inset-x-0 fx:after:-bottom-1.5 fx:after:h-0.5 fx:after:rounded-full fx:after:bg-accent fx:after:scale-x-100 fx:after:transition-[scale] fx:after:duration-200";
