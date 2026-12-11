# U4c: two-column sign-in pages (wave 3)

On the student host, from 1024 px up, the sign-in pages show a navy brand panel beside the form. Phones stay as they are. The admin host's sign-in (`StaffAuthShell`) does not change. Follow PATTERNS.md exactly.

## Files you own

- `web/src/app/(auth)/layout.tsx`
- `web/src/app/(auth)/_components/auth-split.tsx` (new)
- `web/src/i18n/messages/en/auth.ts` and `bn/auth.ts` (new keys only)
- `docs/ui-overhaul/progress/u4c.md`

Do not edit the page files (`login/page.tsx` and so on). If one must change for the layout to work, write it under "Needs orchestrator".

## Read first

- `docs/ui-overhaul/PATTERNS.md`, `web/src/components/ui/fx.ts`
- `web/src/app/(auth)/layout.tsx`, `_components/auth-ui.tsx`, `login/page.tsx`, `register/page.tsx`: see how each page sets its own width and card
- `web/src/components/shell/logo.tsx`
- `web/src/components/student/landing/hero.tsx`: the hero line, and which text key it uses
- `web/src/i18n/messages/en/auth.ts`, `landing.ts`

The shell gives the sign-in paths a 1024 px column from `lg` up. U3 adds that in parallel, so you will not see it in your worktree. Build as if the column is `max-w-5xl`.

## Steps

1. **`auth-split.tsx`** (new, server component; no `"use client"` unless you need `useLocale`, in which case add it). `AuthSplit({ children })` renders:
   ```
   <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-stretch">
     <aside aria-hidden="true" className="hidden lg:flex …brand panel…">…</aside>
     <div className="min-w-0 lg:self-center">{children}</div>
   </div>
   ```
   - **The brand panel:**
     - `relative overflow-hidden rounded-card bg-band p-8 text-on-band flex-col justify-between gap-8`;
     - the logo: the `Logo` component, or the dark logo image the footer uses;
     - the hero line: reuse the landing hero's title key, `text-title`;
     - three short points, each with a lucide `Check` icon in a `size-8 rounded-full bg-on-band/10` tile, new keys `auth.split.point1` to `point3`;
     - a soft pattern: one absolutely placed decorative `<div>` with `bg-[radial-gradient(circle_at_top_right,color-mix(in_srgb,var(--accent)_25%,transparent),transparent_60%)]` and `pointer-events-none absolute inset-0`.
   - The panel is `aria-hidden` and has no links, so focus order is unchanged.
2. **`layout.tsx`:** for the student surface only, wrap `{children}` in `<AuthSplit>` inside `StudentShell`. The staff branch is untouched.
3. **Phones:** the panel is hidden below `lg`, so nothing changes there. Check that no page's own `max-w-*` or `mx-auto` now looks wrong inside the right-hand column. If a page's card is centred with `mx-auto max-w-md`, that still works.
4. **Card shadow:** do not edit the pages. Note in progress whether the cards would gain from `fx:shadow-elev-2`, for the orchestrator.

## Text

Keys `auth.split.point1`, `point2` and `point3`, in English and Bangla. The points, in natural Bangla:
- লাইভ এমসিকিউ ও লিখিত পরীক্ষা, সঙ্গে সঙ্গে ফল
- বিজেএস ও বার কাউন্সিলের জন্য সাজানো প্যাকেজ ও কোর্স
- মেধাতালিকায় নিজের অবস্থান দেখুন

English: "Live MCQ and written exams with instant results", "Packages and courses built for BJS and Bar Council", "See where you stand on the merit list".

Check `landing.ts` for an existing phrase that says the same, and match its wording.

## Done when

- `npx tsc --noEmit -p .` and eslint pass on your files.
- Each step is committed, and the progress file is up to date.
