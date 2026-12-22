# Brief W5: menus (Materials), footer colour, sidebar numbers with explanations

Worktree `F:\cc-wt\cr-w5`, branch `cr/w5-shell`. Wave 1. Features: PLAN F4, F6, F14 (web). Contracts: CONTRACTS 3.9, 4, 5, 6.
Owned files: README section 4, row W5.

## Read first

- `web/src/components/shell/site-menu.tsx`, `student-shell.tsx` (`TOP_LINKS`, `StudentLinks`, `WideNav`), `student-sidebar.tsx`,
  `site-footer.tsx`, `staff-sidebar.tsx` (count badge, lines 170–215), `staff-shell.tsx`, `staff-nav.ts`
- `web/src/lib/api/exam/staff-attention.ts`, `web/src/app/(site)/materials/page.tsx`, `web/src/components/shop/store/browse-page.tsx`
  (`ShowChoice`, the free branch), `web/src/app/globals.css` (theme blocks at about lines 283–520)
- `@radix-ui/react-popover` usage elsewhere (Grep `react-popover`) to copy

## Steps (commit after each)

1. **Materials (F4).** `materials/page.tsx`: drop the bookstore redirect. `useSiteNav`: always include Materials (`/materials`); with the
   bookstore on, Bookstore comes first, then Materials. Phone drawer: the same. Student top bar `TOP_LINKS`: add `{ href: "/materials",
   key: "materials" }` after Routine and the `common.nav.materials` label (en "Materials", bn "ম্যাটেরিয়ালস"). Student sidebar already
   lists Materials; check it shows with the bookstore on. `browse-page.tsx`: the free choice and its heading read **Materials** (labels in
   `shopStore.ts`); address unchanged.
2. **Footer (F6).** In `globals.css` add `--footer` / `--on-footer` to every theme block (light site + light staff: `#163a63` / `#eef3fa`;
   both dark blocks and the `prefers-color-scheme: dark` blocks: `var(--band)` / `var(--on-band)`), and `--color-footer`,
   `--color-on-footer` in `@theme inline` next to `--color-band`. `site-footer.tsx`: `bg-footer text-on-footer`, the dark-background logo
   always, every `text-text`/`text-muted`/`dark:` colour inside replaced by `text-on-footer` or `text-on-footer/80`; links keep a visible
   focus ring on navy. Check contrast ≥ 4.5:1 for body text.
3. **Attention hook.** `lib/api/shop/attention.ts`: `useShopAttention(enabled)` (`/api/v1/staff/shop/attention`, refetch 30 s, on focus).
   In `staff-attention.ts`, when the role is MASTER_ADMIN or SYSTEM_ADMIN and `shopEnabled`, add `shopOrders = toConfirm + toPack + toShip +
   refundsDue`, `shopStock = outOfStock + lowStock`, `shopReviews = reviewsPending`, and export the raw parts (a second return value or a new
   hook `useAttentionParts(role)` that returns `{ key, parts: { label, count, href? }[] }[]`). Parts:
   - shopOrders: "{n} new orders to confirm" (`/staff/bookstore/orders?status=PLACED`), of which "{n} to confirm by phone"
     (same link), "{n} to pack" (`?status=CONFIRMED`), "{n} to ship" (`?status=PACKED`), "{n} refunds to record" (no link).
   - shopStock: "{n} out of stock" (`/staff/bookstore/stock?stock=OUT`), "{n} running low" (`?stock=LOW`).
   - shopReviews: "{n} reviews waiting for approval" (`/staff/bookstore/reviews`).
   - every existing count: one part with its existing `staffNav.waiting.<key>` / pending sentence, no link.
   Zero parts are left out.
4. **Popover on the number.** In `staff-sidebar.tsx`, wrap the count pill in a Radix Popover opened on pointer enter / focus and closed on
   leave / blur / Escape (controlled `open`; the pill becomes a `button` with `aria-label` = the full sentence, placed **beside** the link,
   not inside it, so a click on the number does not navigate). Content: one line per part. The collapsed sidebar dot gets the same popover.
5. **"Needs your attention" strip.** New `components/shell/attention-strip.tsx`, rendered by `staff-shell.tsx` above the page content when
   the active nav item has a count > 0: heading "Needs your attention" and the parts as links (or text). Uses `bg-warn-fill/15`, `rounded-card`,
   44 px links, wraps on phones. Texts in `staffAttention.ts`.

## Tests (`web/tests/cr-w5/`)

- Menus: Materials in the visitor bar, the drawer and the student top bar with the bookstore on; `/materials` page renders without
  redirect (render the page component).
- Footer: has `bg-footer`; uses the dark-background logo.
- Attention: counts added up per key; zero parts dropped; role gate (instructor gets none).
- Sidebar: hovering the Orders number shows the three part lines; clicking it does not navigate.
- Strip: shows on the active item with a count, links carry the filter.

## Done when

All steps committed; `tsc`, `eslint` on changed files and `vitest run tests/cr-w5` pass; progress file current.
