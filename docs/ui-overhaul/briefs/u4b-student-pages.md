# U4b: detail pages, dashboard, results, course lessons and the rest (wave 3)

The pages a student reads and acts on: exam, package and course detail pages, the dashboard, results, the leaderboard, lessons, account, notices, reviews and my-admission. Follow PATTERNS.md exactly.

## Files you own

- **Catalog details** (`web/src/components/student/catalog/`): `detail-layout.tsx`, `exam-page.tsx`, `module-page.tsx`, `included-list.tsx`, `lms-blocks.tsx`, `favourite-button.tsx`, `price-line.tsx`, `routine-page.tsx`, `offline-payment-panel.tsx`, `offline-purchases.tsx`
- **Dashboard:** `web/src/components/student/home/home-page.tsx`, `popular-section.tsx`
- **Results** (`web/src/components/student/result/`): `results-hub.tsx`, `result-summary.tsx`, `leaderboard-page.tsx`, `retake-request-panel.tsx`. **Not `result-page.tsx`**: U1 owns its paper wrapper, and nothing else in it changes.
- **Courses** (`web/src/components/lms/student/`): `course-page.tsx`, `course-contents.tsx`, `course-reviews.tsx`, `enrolment-panel.tsx`, `learn-page.tsx`, `course-routine.tsx`, `course-payments-card.tsx`, `checkout-page.tsx`. **Not `video-player.tsx`.**
- **Other student components:** `web/src/components/student/reviews/*`, `web/src/components/student/announcements/*`, `web/src/components/student/my-admission/*`, `web/src/components/notice-board/*`
- **Pages:** `web/src/app/(site)/account/**`, `web/src/app/(site)/notices/**`
- **Text:** `web/src/i18n/messages/en/home.ts`, `result.ts` and their `bn/` pairs (new keys only)
- `docs/ui-overhaul/progress/u4b.md`

## Read first

- `docs/ui-overhaul/PATTERNS.md`
- `web/src/components/ui/fx.ts`, `ui/reveal.tsx`, `ui/page-header.tsx` (`band`), `ui/card.tsx` (`interactive`), `ui/list-card.tsx`
- Each file you own
- These tests, to see which classes they check (do not run or edit them): `web/tests/ws-p4/detail-layout.test.tsx`, `ws-p4/detail-pages.test.tsx`, `reviews/review-places.test.tsx`, `my-admission/page.test.tsx`, `home/popular-half.test.tsx`

## Steps

1. **Detail frame** (`detail-layout.tsx`, `exam-page.tsx`, `module-page.tsx`, `course-page.tsx`).
   - **The cover:** in a frame with `rounded-card shadow-elev-2 overflow-hidden`. Add only what is missing; keep the size classes.
   - **The buy or enrol card** (the sticky side card on desktop): add `fx:shadow-elev-2` and an accent top edge, `border-t-4 border-t-accent`. If the card already has a top border colour, add nothing and note it.
   - **Included items** (`included-list.tsx`, `lms-blocks.tsx`, `course-contents.tsx`): rows that are links get `group fx-transition`, `fx.tint`, `fx.rowBar`, and a chevron with `fx.arrowSlide`, if they have one. Plain rows get nothing.
   - **Teacher and review cards** (`course-reviews.tsx`, `student/reviews/*`): `Card interactive` if the card holds a link, otherwise `fx-transition fx:hover:shadow-elev-2`.
   - **Favourite button** (`favourite-button.tsx`): `fx-transition`, `fx.pressIcon`; the heart icon gets `key={String(isFavourite)}` and `fx:animate-pop`, so it pops when toggled.
2. **Dashboard** (`home-page.tsx`, `popular-section.tsx`).
   - **Welcome and reminder cards ("nudges"):** a tinted start edge, `border-s-4 border-s-accent`. They keep their dismiss buttons as they are; no exit animation.
   - **`DoorLink` cards:** `group fx-transition`, `fx.liftCard`, `fx.press`; the icon tile `fx:group-hover:scale-108`; any arrow `fx.arrowSlide`.
   - **The upcoming-exam card:** a small dot before its status, `<span aria-hidden="true" className="inline-block size-2 rounded-full bg-accent fx:animate-pulse" />`, shown only when the exam is live or about to start (read how the card decides). The countdown is not changed.
   - **Door sections below the first screen:** wrap each section in `<Reveal>`.
3. **Results** (`results-hub.tsx`, `result-summary.tsx`, `leaderboard-page.tsx`).
   - **Results hub rows:** the same status stripe as U4a step 3 (copy the pattern: a `w-1` `absolute` span on the start edge, the row `relative overflow-hidden`, the start padding up by 4 px):
     - passed: `bg-ok`;
     - failed: `bg-danger`;
     - pending or awaiting marks: `bg-border`.

     The score sits in a round badge: `inline-flex min-w-12 items-center justify-center rounded-full bg-accent/10 px-2 py-1 text-label font-semibold text-text-accent`. Clickable rows get `fx-transition`, `fx.liftCard`, `fx.press`.
   - **Result summary, score bar:** the filled part grows from 0 on first view.
     - Add `origin-left fx-transition duration-500` to the filled element.
     - Add a `shown` state, set to `true` in a `requestAnimationFrame` inside a `useEffect` on mount (cancel it on unmount).
     - While `!shown`, add `fx:scale-x-0`.

     Do not animate `width`. If the bar is not a separate element, skip this and note it.
   - **Leaderboard top three rows:** a start-edge stripe (the same pattern):
     - 1st: `bg-accent` (gold);
     - 2nd: `bg-muted` (silver);
     - 3rd: `bg-warn` (bronze).

     The student's own row keeps its existing highlight.
4. **Course lessons** (`learn-page.tsx`, `course-contents.tsx`).
   - **Lesson list rows:** `fx-transition`, `fx.tint`, `fx.rowBar`.
   - **The current lesson:** `fx.rowBarOn` (instead of `rowBar`) and a `Play` icon (lucide, `size-4`, `text-text-accent`) before its title, with `aria-current="true"`. Read how the page knows the current lesson.
   - Do not touch the video player or its container's size.
5. **Hub pages.**
   - **`PageHeader band`** on the results hub, the leaderboard page, `/account`, `/notices`, the routine page, and the my-admission page.
   - **Cards and rows** on these pages and in `announcements/*`, `notice-board/*`, `my-admission/*`, `offline-*` and `checkout-page.tsx` use the shared components already. Add effects only to hand-made link cards (an `<a>` or `<Link>` styled as a card): `group fx-transition`, `fx.liftCard`, `fx.press`.

## Text

New text should not be needed. If it is, add keys only in `home.ts` or `result.ts`, with natural Bangla.

## Done when

- Each step passes `npx tsc --noEmit -p .` and eslint on your files.
- Each step is committed, and the progress file is up to date.
