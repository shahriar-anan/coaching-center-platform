# Success stories: plan

> **As built (23 Dec 2026).** Shahriar agreed to the defaults in section 9, with three changes after seeing demos:
> - The site's own theme, with no gold `--honour` token.
> - No arched "door" frames and no big spotlight. Instead, a **collage** like the reviews wall: small cards (a round photo, the name, the exam and year, the post, one line) in three drifting columns on the navy band. Six stories or more drift; fewer stand still in a grid. A click opens the whole story.
> - No featured flag and no batch fields.
>
> What was built:
> - V125 (`success_stories`), the 13 endpoints in section 3.3 without `/featured`, and the permissions in 3.2.
> - Photos are a 1200 px full image and a 320 px thumb. The smallest accepted side is 240 px.
> - The full page `/success-stories`, linked from More.
> - The staff list, with up/down ordering, and the editor, with a face-point picker, the consent tick and a live card preview.
>
> Sections 2.1 to 2.4 below describe the earlier spotlight design and are kept for the record.

Branch `feat/success-stories` (worktree `F:\cc-wt\stories`, from 2437cd9f; the course-filter pill commit 1ee593ac is on top).
Written 23 Dec 2026. Plan only: nothing is built and nothing has been run. Every path and name below was checked against
this branch.

**Goal.** A "Success stories" segment on the public homepage (`সাফল্যের গল্প`), showing former students who became judges
(BJS), advocates (Bar Council) and so on. It needs its own look and some motion, unlike the other sections. The Master Admin
and System Admins write the stories: photo, name, achievement, story and a few details, in Bangla and English. A full page at
`/success-stories` holds every story.

---

## 0. Research: what the reference site does

**De Jure Academy** (dejureacademy.com; the "Dijur Academy" Shahriar named) was checked on 23 Dec 2026.

- **What is on the page:**
  - The homepage section is headed "Our Success Journeys", with the line "Real stories of real people achieving
    extraordinary milestones with us."
  - About 21 cards sit in **two rows that scroll sideways**. The list is repeated to make a marquee.
  - Each card has a 48 px round photo, the name, a one-word title ("সহকারী জজ"), five stars and a one-line Bangla quote, with
    a faint quote mark in the corner.
  - The page is dark.
  - There is no full page and no detail view: the quote is the whole story.
  - Many cards use a grey placeholder person, and the stars mean nothing on a result.
- **What works:** sheer volume (a wall of real names reads as proof), Bangla first, a short line from each person, and
  constant gentle motion.
- **What does not:**
  - tiny photos;
  - every card looks the same, with no hero story;
  - no exam, batch or year;
  - nowhere to read more;
  - placeholder avatars weaken the proof.

**Indian judiciary coaching "toppers" pages** (for example Toprankers' Judiciary Gold) group results by exam and year, with
rank and name. In this field, **rank and exam/year** are what readers look for.

**Legal warning found during research (needs Shahriar's attention).**

- On 25 Aug 2026, BSS reported a Bangladesh Supreme Court circular signed by the Registrar General.
- It says members of the judicial service "may not directly or indirectly use, or allow the use of, their name, designation,
  photograph or identity" to promote commercial coaching.
- A story with a serving Assistant Judge's photo, name and title on a coaching site's homepage is exactly that.
- The feature is still useful: for advocates, for people not yet in service, and for judges who consent where that is lawful.
  But the client must decide what goes on it.
- The plan therefore adds a **consent tick** before a story can be published (section 3.4) and raises the issue as Q1.

## 1. How it differs from Reviews, and how it fits the page

`reviews.tsx` is the wall of staff-picked **exam reviews**: a rating, a comment and what was reviewed. Students write them in
the app. Success stories are **outcomes** written by staff: a person, the post they reached, exam, year, rank and a longer
story. Both stay on the page.

- **Place:** stories go **before** Steps ("how to start"): Upcoming, then Success stories, then Steps, then Reviews.
- **Look:** stories are a dark "hall of honour" band with large portrait photos. Reviews stay a light masonry wall.
- **No two dark bands touch:** the order runs Offline (navy band), Upcoming (light), Stories (dark band).

**Fit with the new pill style (commit 1ee593ac).** The course filter above it on the page is now separate pill buttons with no
bar or card behind them: `min-h-11 rounded-full border px-5 text-label font-semibold`, in a plain row. The stories work uses
the same language:

- Every chip-like control in the segment, on the full page and in the editor is a **separate `rounded-full` pill**, never set
  in a shared bar or boxed group. That covers the filter chips, title badge, rank chip, track tallies, the "featured" and
  "published" pills, and the bn/en preview toggle.
- Pills use the same height (44 px for buttons; smaller for read-only chips), padding (`px-5` for buttons) and weight.
- On the dark band, pills are outlined (`border-on-band/25`, the active one filled `bg-on-band text-band`), so they read as
  the band-coloured twin of the course pills.
- Prev/next and pause are round icon buttons, which keeps the same rounded vocabulary.
- **Do not edit `courses.tsx`.** If a shared pill class is wanted later, it can be extracted in a separate change.

## 2. What visitors see

### 2.1 Homepage segment (`web/src/components/student/landing/success-stories.tsx`)

**Band.** Full width and darker than the Offline band, so it reads as a separate "evening" scene:
`bg-[linear-gradient(170deg,color-mix(in_oklab,var(--band)_70%,black)_0%,var(--band)_60%,color-mix(in_oklab,var(--band)_80%,#3b6cc4)_100%)]`
with `text-on-band`. Two decorations, both `aria-hidden`:

- **Spotlight:** a soft radial glow behind the featured story that drifts slowly (20 s, ease-in-out, alternate).
- **Arches:** the same faint courthouse arches the hero and Offline use (`rounded-t-full border-2`), repeated three times at
  rising heights along the far edge, like colonnade columns.

**One new colour token, `--honour`** (warm gold, same value in light and dark): `#e2b65c`, about 8.9:1 against
`color-mix(band 70%, black)`.

- It is used only on this band: the laurel, rank chips, the title badge outline and the marquee photo rings.
- Why a new token: the brand art is navy and gold (hero.tsx comment), but `--accent` is now blue. A scoped token keeps gold
  off every other page.
- If Shahriar prefers no gold, it swaps to `--accent-text` in one place.

**Layout on desktop (lg and up).** The content sits in `max-w-6xl` and has three parts.

1. **Heading row**
   - Start side:
     - a small laurel icon with the eyebrow "আমাদের গর্ব" (no uppercase or letter-spacing on Bangla);
     - the H2 "সাফল্যের গল্প" in `font-display`, 28 px (36 px from md);
     - a one-line subtitle.
   - End side:
     - **tally pills** that count up once when first seen, for example "১২+ বিচারক" and "৪০+ আইনজীবী". Each is the number of
       published stories in one `track` (section 3.1). A track with zero stories is left out; if every track is zero, the
       tallies are hidden.
     - under them, the link "সব গল্প পড়ুন →" to `/success-stories`, styled like `SEE_ALL_LINK` but recoloured for the band.
2. **Spotlight**, two columns (`[minmax(0,0.9fr)_minmax(0,1.1fr)]`)
   - **Photo:** the featured story's portrait in a 4:5 **arched frame** (`rounded-t-full rounded-b-3xl`).
     - A 2 px `--honour` outline is set off behind it (the hero's offset-outline idiom).
     - `object-position` comes from the story's focus point.
     - A very slow Ken-Burns zoom runs from scale 1 to 1.06 over 9 s.
   - **Text**, top to bottom:
     - the title badge pill, for example "সহকারী জজ · ১৬তম বিজেএস", outlined in `--honour`, with a one-time gold shimmer sweep
       as it enters;
     - the name, 32 px extrabold;
     - a rank pill ("মেধাক্রম ৭") when a rank is set;
     - the quote, large, with a gold quote mark;
     - the first ~3 lines of the story;
     - "পুরো গল্প পড়ুন", which opens the story dialog (section 2.3).
   - **Rotation:**
     - Featured stories change every **8 s** with a crossfade (opacity plus an 8 px slide).
     - Round prev/next buttons and small dots sit under the text. The active dot fills like a progress bar over the 8 s.
     - Rotation pauses on hover, on focus inside, when the tab is hidden (`visibilitychange`), and after any manual
       prev/next/dot press.
3. **Wall of honour (marquee)** across the full band width, not boxed
   - The edges fade out with `mask-image: linear-gradient(90deg, transparent, black 8%, black 92%, transparent)`.
   - **Two rows** of compact **portrait tiles**, about 168 × 220 px each: an arched photo with a thin gold ring, the name and
     a one-line title.
   - Row 1 drifts toward the start, row 2 toward the end, at 40 s and 48 s per loop. The list is rendered twice and moved by
     -50%; no JS ticker.
   - The marquee pauses on hover and while a tile has focus (`group-hover:[animation-play-state:paused]` and
     `:focus-within`).
   - Each tile is a button that opens that story's dialog.
   - Only stories **with a photo** go in, which avoids De Jure's placeholder problem.
   - At most 24 tiles (12 per row). Below **6** stories with photos, the marquee is left out and the spotlight carries the
     segment alone.

**Layout on phone (below md).**

- The heading stacks, and the tally pills wrap under it.
- The spotlight stacks: the photo is 72% of the width and centred, with the text under it.
- Prev/next buttons are hidden. Visitors swipe (pointer events, 40 px threshold) or use the dots.
- The marquee is **one row**. With reduced motion it becomes a `scroll-snap-x` row the visitor swipes, with `.scroll-clean`
  and an edge fade (both exist).
- Every tap target is at least 44 px.

**Layout on tablet (md).** The spotlight stays two columns with a smaller photo; the marquee stays two rows.

**Which story is featured.**

- Stories with `featured = true` (at most 6) rotate in the spotlight, in `position` order.
- With none featured, the first published story **with a photo** is used.
- With no photos at all, the first published story shows with an initials medallion.

**Empty state.** The segment returns `null` while the read is pending, when it fails, or when no story is published. This is
the same rule as `Reviews` and `Featured`, so a fresh install or a hidden-only list shows nothing. There is no skeleton,
because the section sits low on the page, as Reviews does.

### 2.2 Full page `/success-stories`

The route file is `web/src/app/(site)/success-stories/page.tsx`. It is a server file with `metadata`, like
`app/(site)/blog/page.tsx`, and renders `components/content/stories/stories-page.tsx`. `/results` is already the student
results hub, so it is not reused.

- **Header band:** the same dark band, shorter, with the title, a one-paragraph lead and the same tally pills, larger.
- **Filters:** a row of **separate pill buttons with no bar behind them**, the same style as the homepage course filter
  (1ee593ac): সব / বিজেএস / বার কাউন্সিল / অন্যান্য, showing only tracks that have stories.
  - A year select appears when stories span more than one year, styled as one more pill with a chevron.
  - The row wraps on phones and does not scroll sideways (the client round's phone rule).
  - The choice is kept in the URL (`?track=BJS&year=2025`), so it can be shared.
- **Grid:** 1 column on phones, 2 from md, 3 from lg, 4 from xl.
  - Each card is an arched portrait on a `bg-card` panel, with the name, the title badge pill, exam and year, a rank pill
    and a 2-line quote.
  - Cards are **grouped by year, newest first**, each group under a year heading ("২০২৫") with a thin gold rule, the way
    toppers pages group by exam and year.
  - When a group scrolls into view its cards rise in one after another (`useInView` with `fx:animate-rise-in`, as
    `reviews.tsx` does).
  - On hover a card lifts (`fx.liftCard`), its photo zooms (`fx.zoomFrame` and `fx.zoomImage`) and the arch outline turns
    `--honour`.
- **Opening a story:** clicking a card opens the story dialog (section 2.3) and sets `?story=<id>`. The link can be shared,
  and Back closes the dialog.
- **Empty page:** `EmptyState` with "শিগগিরই এখানে আমাদের শিক্ষার্থীদের গল্প থাকবে" and links to courses and exams.
- **Read error:** `ErrorState` with a retry.
- **Menu:** add the page to the site menu's "More" (`navExtra`) list after Blog, and to the phone drawer list, both in
  `site-menu.tsx`. The footer is unchanged.

### 2.3 Story dialog (shared by both)

The dialog is `components/content/stories/story-dialog.tsx`, built on the existing `ui/dialog.tsx` (Radix).

- **Content:**
  - the arched 4:5 photo, the name and the title badge;
  - pills for exam, year and rank;
  - the optional batch line ("SYMAM LAW রিটেন ব্যাচ ২০২৪");
  - the quote;
  - the full story as plain paragraphs (`whitespace-pre-line`).
- **Navigation:** prev/next buttons step through the current list.
- **On phones:** it opens as a full-height sheet.
- **Behaviour:** Radix gives the focus trap and Escape. The dialog is `aria-labelledby` the name.

### 2.4 Motion rules (all of it)

- Every effect class is under the `fx:` variant, so nothing moves inside `data-calm`.
- Every keyframe has `motion-reduce:animate-none`. The global `prefers-reduced-motion` rule in `globals.css` already cuts
  durations.
- With reduced motion:
  - the spotlight **does not rotate on its own** (manual only);
  - the marquee is a still row that can be swiped;
  - the tallies show their final numbers (`useCountUp` behaviour);
  - the Ken-Burns zoom and the spotlight drift are off.
- New keyframes go in the `globals.css` `@theme` block:
  - `--animate-marquee` (translateX 0 to -50%);
  - `--animate-ken-burns`;
  - `--animate-honour-sweep` (background-position sweep);
  - `--animate-spot-drift`.

  Row 2 of the marquee uses `animation-direction: reverse`.
- The timer, pausing and swipe handling live in one small hook, `landing/use-rotation.ts`. It stops when the tab is hidden or
  the section is off screen.

### 2.5 Accessibility

- The section is `aria-labelledby` its H2.
- **Spotlight carousel** (WAI carousel pattern):
  - The spotlight has `aria-roledescription="carousel"`. Each slide is `role="group" aria-roledescription="slide"`, labelled
    like "৩টির মধ্যে ১".
  - Its live region is `aria-live="off"` while rotating and `polite` after manual navigation.
  - A visible **pause** button stops rotation (WCAG 2.2.2, since the motion lasts more than 5 s).
- **Marquee:**
  - The duplicate copy is `aria-hidden="true"` and `inert`, so screen readers and the keyboard meet each story once.
  - Tiles are buttons labelled "{name}, {title}: গল্পটি পড়ুন".
  - The marquee pauses while a tile has focus.
- **Images:** photos have `alt` = the name. Arches and glows are `aria-hidden`.
- **Contrast:**
  - on-band text on the darkest band stop is about 14:1;
  - `--honour` is about 8.9:1;
  - focus rings on the band use `outline-on-band`, so they stay visible.

### 2.6 Bangla typography

- Kalpurush, with `font-size-adjust` (already set on `html:lang(bn)`).
- No uppercase, letter-spacing or italics on Bangla.
- The story body uses `leading-relaxed` or more.
- Bangla line clamps get 1 px of extra bottom padding, so descenders are not cut.
- Numbers go through `formatNumber` / `toBengaliDigits` from `@/lib/format`.
- Exam labels such as "১৬তম বিজেএস" are free text typed by the admin, so ordinals read naturally.
- Each field shows `xxxBn` for bn and `xxxEn` for en, falling back to Bangla when the English is empty (Q3).

### 2.7 Dark mode

- Only tokens are used: `--band`, `--on-band`, `--card`, `--text`, `--muted`, `--border`, plus `--honour`, which passes on the
  dark band `#16263d` too.
- In dark mode the band's darkest stop is close to the page colour, so the band gets 1 px `border-on-band/10` lines top and
  bottom to keep it reading as a band.
- Full-page cards use `bg-card`.

## 3. Data, API and storage

### 3.1 Migration `V125__success_stories.sql` (number to be confirmed at merge; see section 8)

```sql
-- Success stories (docs/success-stories/PLAN.md): staff-written stories of former students (judges, advocates, ...) for the
-- homepage segment and /success-stories. Bangla text is required; English is optional and falls back to Bangla on screen.
-- The photo lives in the file store as two re-encoded JPEGs (full and thumb); only their stored names are kept here.
CREATE TABLE success_stories (
    id                  UUID PRIMARY KEY,
    track               VARCHAR(8)    NOT NULL DEFAULT 'BJS',
    name_bn             VARCHAR(120)  NOT NULL,
    name_en             VARCHAR(120)  NULL,
    title_bn            VARCHAR(120)  NOT NULL,          -- the achievement: "সহকারী জজ", "অ্যাডভোকেট, ঢাকা জজ কোর্ট"
    title_en            VARCHAR(120)  NULL,
    exam_bn             VARCHAR(80)   NULL,              -- "১৬তম বিজেএস", "বার কাউন্সিল ২০২৪"
    exam_en             VARCHAR(80)   NULL,
    batch_bn            VARCHAR(80)   NULL,              -- the SYMAM LAW batch or course, free text
    batch_en            VARCHAR(80)   NULL,
    result_year         SMALLINT      NULL,
    merit_rank          INTEGER       NULL,
    quote_bn            VARCHAR(240)  NULL,
    quote_en            VARCHAR(240)  NULL,
    story_bn            TEXT          NULL,              -- plain text, paragraphs by blank line; max length checked in the API
    story_en            TEXT          NULL,
    photo_stored_name   VARCHAR(64)   NULL,
    thumb_stored_name   VARCHAR(64)   NULL,
    photo_byte_size     BIGINT        NULL,
    thumb_byte_size     BIGINT        NULL,
    photo_focus_x       SMALLINT      NOT NULL DEFAULT 50,
    photo_focus_y       SMALLINT      NOT NULL DEFAULT 30,
    featured            BOOLEAN       NOT NULL DEFAULT FALSE,
    published           BOOLEAN       NOT NULL DEFAULT FALSE,
    published_at        TIMESTAMPTZ   NULL,
    consent_at          TIMESTAMPTZ   NULL,              -- when staff confirmed the person agreed to be shown
    consent_by          UUID          NULL REFERENCES users (id),
    position            INTEGER       NOT NULL DEFAULT 0,
    created_by          UUID          NULL REFERENCES users (id),
    updated_by          UUID          NULL REFERENCES users (id),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    deleted_at          TIMESTAMPTZ   NULL,
    CONSTRAINT success_stories_track_check CHECK (track IN ('BJS', 'BAR', 'OTHER')),
    CONSTRAINT success_stories_year_check CHECK (result_year IS NULL OR result_year BETWEEN 1990 AND 2100),
    CONSTRAINT success_stories_rank_check CHECK (merit_rank IS NULL OR merit_rank BETWEEN 1 AND 99999),
    CONSTRAINT success_stories_focus_check CHECK (photo_focus_x BETWEEN 0 AND 100 AND photo_focus_y BETWEEN 0 AND 100),
    CONSTRAINT success_stories_photo_pair_check CHECK ((photo_stored_name IS NULL) = (thumb_stored_name IS NULL)),
    CONSTRAINT success_stories_publish_check CHECK (NOT published OR (photo_stored_name IS NOT NULL AND consent_at IS NOT NULL))
);

CREATE INDEX success_stories_public_idx ON success_stories (position, created_at)
    WHERE deleted_at IS NULL AND published;
```

- **No content-type columns:** the image pipeline always writes `image/jpeg` (`ExamImageProcessor`).
- **`track`** drives the tallies and the filter pills: BJS shows as "বিচারক", BAR as "আইনজীবী", OTHER as "অন্যান্য".
- **`publish_check`** makes the database refuse a published story with no photo or no consent. If Q2 is answered "photo
  optional", drop the photo part.
- **Rollback-safe:** the migration only adds a table, so the previous jar runs against it untouched.

### 3.2 Permissions

Add two permissions to `auth/permission/Permissions.java`:

| Permission | Covers | Granted to |
|---|---|---|
| `SUCCESS_STORY_EDIT` | create, edit, photo, publish, hide, feature, reorder | MASTER_ADMIN and SYSTEM_ADMIN |
| `SUCCESS_STORY_DELETE` | delete | MASTER_ADMIN only |

- The delete split is forced by the platform: `PermissionCatalog.grant` throws when a `*_DELETE` permission goes to any role
  other than Master Admin. `AuthorizationTest.onlyMasterAdminCanReceiveADeletePermission` tests that rule.
- The grants go in a new `site/content/SuccessStoryPermissionContributor.java`, modelled on
  `notices/SiteNoticePermissionContributor.java`.
- This differs from the blog, where only the Master Admin publishes, because Shahriar said both admins manage stories.
- A System Admin removes a story by **hiding** it (Q4).

### 3.3 Endpoints

The code goes in package `com.coachingcenter.api.site.content`, to reuse the package-private `ContentSupport` helpers
(`actorId`, `denied`, `notFound`, `validation`, `tooLarge`, `text`).

| Method and path | Who | What |
|---|---|---|
| `GET /api/v1/public/success-stories` | anyone | Every published story in `position` order (the list stays small). Already open under `GET /api/v1/public/**` in `SecurityConfig`. |
| `GET /api/v1/public/success-stories/{id}/photo?size=full\|thumb` | anyone | 404 unless the story is published and has a photo. Sends `Cache-Control: public, max-age=3600`, the value `BlogPublicController.PUBLIC_CACHE` uses. The URL carries `?v=<updated_at millis>`. |
| `GET /api/v1/staff/success-stories` | EDIT | Every story that is not deleted, published or hidden, by position. |
| `GET /api/v1/staff/success-stories/{id}` | EDIT | One story. |
| `POST /api/v1/staff/success-stories` | EDIT | Create. The story starts hidden, at the end of the order. |
| `PUT /api/v1/staff/success-stories/{id}` | EDIT | Replace the text fields, track, year, rank and focus point. |
| `PUT /api/v1/staff/success-stories/{id}/photo` (multipart `file`) | EDIT | Set or replace the photo. |
| `DELETE /api/v1/staff/success-stories/{id}/photo` | EDIT | Remove the photo. Refused while the story is published (the database check would refuse it too). |
| `GET /api/v1/staff/success-stories/{id}/photo?size=` | EDIT | Staff preview, loaded as a blob like the blog's `loadStaffCover`. Sends `private, max-age=300`. |
| `POST /api/v1/staff/success-stories/{id}/publish` body `{ consent: true }` | EDIT | Needs a photo and `consent: true`. The first time, it records `consent_at` and `consent_by`. Otherwise 400, `field: photo` or `field: consent`. |
| `POST /api/v1/staff/success-stories/{id}/hide` | EDIT | Unpublish; also clears `featured`. |
| `POST /api/v1/staff/success-stories/{id}/featured` body `{ featured }` | EDIT | Published stories only, at most 6 featured; otherwise 400, `field: featured`. |
| `POST /api/v1/staff/success-stories/order` body `{ ids }` | EDIT | Every live story once, in the new order (the `MaterialStaffService.order` rule). |
| `DELETE /api/v1/staff/success-stories/{id}` | DELETE | Soft delete (`deleted_at`). Both photo files go after the commit through `fileStorage.commitReplacement(null, name)`. |

That is **14 new OpenAPI operations**. The URL shapes follow materials (`/publish`, `/hide`, `/order`) and the blog (`/cover`
here becomes `/photo`).

**Records**, after `BlogStaffService`:

- `StoryInput(track, nameBn, nameEn, titleBn, titleEn, examBn, examEn, batchBn, batchEn, resultYear, meritRank, quoteBn,
  quoteEn, storyBn, storyEn, focusX, focusY)`
- `StaffStory`: everything in `StoryInput`, plus `id`, `photoUrl`, `thumbUrl`, `featured`, `published`, `publishedAt`,
  `consentAt`, `position`, `createdAt`, `updatedAt`.
- `PublicStory`: the same without consent and the audit columns.

### 3.4 Validation

Errors use the existing `FieldErrorDetail` field-error shape.

- **Text fields** (all trimmed):

  | Field | Rule |
  |---|---|
  | `nameBn`, `titleBn` | required, at most 120 |
  | `nameEn`, `titleEn` | optional, at most 120 |
  | `examBn/En`, `batchBn/En` | at most 80 |
  | `quoteBn/En` | at most 240 |
  | `storyBn/En` | at most 4000; plain text: control characters other than `\n` are stripped, and 3 or more blank lines collapse |

- **Choices and numbers:** `track` must be BJS, BAR or OTHER. `resultYear` runs from 1990 to the current year + 1,
  `meritRank` from 1 to 99999, and `focusX/Y` from 0 to 100.
- **Q3 default:** once any English field is filled, `nameEn` and `titleEn` become required.
- **Publishing:** needs a photo and `consent: true`. Editing a published story keeps it published.
- **Photo:**
  - types `image/jpeg`, `image/png` and `image/webp` (as `ExamImageStorage` allows);
  - at most 8 MB, like `BlogStaffService.MAX_COVER_UPLOAD_BYTES`;
  - images under **400 × 500 px** are refused ("Use a photo at least 400 × 500 pixels.").
- **Deleted stories:** any write to a deleted id answers 404.

### 3.5 Image pipeline

`ExamImageProcessor` already applies EXIF orientation, scales the longest side to 1600 and writes JPEG at quality 0.72.

1. **Overload in `files/ExamImageProcessor.java`:** add `process(InputStream input, int maxLongestSide)`. The existing
   `process(InputStream)` delegates with 1600. About 6 lines.
2. **New `site/content/StoryPhotos.java`:**
   - reads the upload once and writes two JPEGs: **full** (longest side 1200) and **thumb** (480);
   - names them with UUIDs under `LocalFileStorage.rootDirectory()`, as `ExamImageStorage.store` does;
   - registers both with `fileStorage.commitReplacement(newName, oldName)`, so a rollback removes the new files and a commit
     removes the old ones.
3. **No server-side cropping.** CSS crops with `object-fit: cover` and `object-position` set to the focus point, which works
   for the arch, the tile and the dialog. No crop or motion library is added: `package.json` has none today, and this plan
   keeps it that way.

### 3.6 Caching

- **Web:** `useSuccessStories()` uses `staleTime: 5 * 60_000`, like `useHomepageVideo` and `usePrepTracks`. Staff writes
  invalidate `["success-stories"]`.
- **API:** one small indexed query, with no server-side cache (nothing in `site/` has one).
- **Photos:** public, one hour, with a versioned URL.

### 3.7 Activity log

The service calls `audit.record(action, "SUCCESS_STORY", id)`, with a local `ENTITY` constant as in `BlogStaffService`.

| Action | When |
|---|---|
| `SUCCESS_STORY_CREATED` | a story is created |
| `SUCCESS_STORY_UPDATED` | its fields are saved |
| `SUCCESS_STORY_PHOTO_CHANGED` | the photo is set, replaced or removed |
| `SUCCESS_STORY_PUBLISHED` | it is published (the first publish also records consent) |
| `SUCCESS_STORY_HIDDEN` | it is hidden |
| `SUCCESS_STORY_FEATURE_CHANGED` | it is featured or unfeatured |
| `SUCCESS_STORY_REORDERED` | the order changes (entity null) |
| `SUCCESS_STORY_DELETED` | it is deleted |

The audit page shows the action codes as they are, so the web needs no change for these.

## 4. Staff screens

**Sidebar entry** in the `website` group, after `prepTracks`:

```ts
{ key: "successStories", group: "website", href: "/staff/success-stories",
  access: { MASTER_ADMIN: "full", SYSTEM_ADMIN: "full" }, icon: Trophy }
```

- Add `"successStories"` to the `StaffNavKey` union in `components/shell/staff-nav.ts`.
- Add the label `common.nav.successStories` to `i18n/messages/{en,bn}/common.ts`.

**Routes** (guarded like `app/(staff)/staff/blog/page.tsx`, with `RequireStaff roles={["MASTER_ADMIN","SYSTEM_ADMIN"]}`):

- `app/(staff)/staff/success-stories/page.tsx`: the list.
- `app/(staff)/staff/success-stories/new/page.tsx` and `.../[id]/page.tsx`: the editor.

**List (`components/staff/site/success-stories-list.tsx`)**

- **Header:** `PageHeader` with breadcrumbs and a "নতুন গল্প" button.
- **Filters:** separate pills, the same as the public filters: সব / প্রকাশিত / লুকানো.
- **Rows**, in `position` order:
  - a 48 px arched thumb, or the initials `Avatar` when there is no photo;
  - name, title, and exam with year;
  - pills: প্রকাশিত or লুকানো, and ★ হোমপেজে সামনে;
  - move up/down `IconButton`s, as in `homepage-video-settings.tsx` and the prep-tracks editor. Each move sends one `order`
    call. There is no drag library, so keyboard and phone work as they are.
- **`RowMenu` per row:**
  - সম্পাদনা;
  - প্রকাশ করুন / লুকান;
  - হোমপেজে সামনে রাখুন / সরান;
  - মুছুন, Master Admin only. A System Admin sees a hint instead: "মুছতে পারেন শুধু মাস্টার অ্যাডমিন; লুকালেও গল্পটি সাইট
    থেকে সরে যায়" (the same idea as `blog.deleteMasterOnly`).
- A counter shows "হোমপেজে সামনে: ৩/৬".
- With no stories, an `EmptyState` with "প্রথম গল্পটি লিখুন".

**Editor (`components/staff/site/success-story-editor.tsx`).** On lg the form sits beside a sticky **live preview**.

- **Basics:**
  - track as three separate pills (বিজেএস / বার কাউন্সিল / অন্যান্য);
  - name (bn required, en optional);
  - achievement title (bn required, en optional), placeholder "সহকারী জজ";
  - exam (bn, en), placeholder "১৬তম বিজেএস";
  - batch (bn, en);
  - year and rank, using `number-input.tsx`.
- **Words:**
  - quote (bn, en), with a counter up to 240;
  - story (bn, en) as a `textarea`, with a counter up to 4000;
  - on lg the two languages sit side by side; on phones they are tabs ("ইংরেজি / বাংলা", as in the prep-tracks editor).
- **Photo:**
  - A `FileDrop` with the hint "কাঁধ থেকে মাথা পর্যন্ত, সোজা তাকানো, অন্তত ৫০০×৬২৫ পিক্সেল, খাড়া (৪:৫) ছবি ভালো দেখায়।"
  - After upload the photo shows in a 4:5 arch. The admin **taps the face** to set the focus point, and a crosshair marks
    it. Arrow keys nudge the point by 2%.
  - Three mini previews show the arch, the marquee tile and the round list thumb.
  - Uploads go through `apiUpload` with the `upload-progress.tsx` bar.
  - As in the blog, a photo needs the story saved first. Dropping a photo on a new story saves it first, when the required
    fields are filled.
- **Publish panel:**
  - a status pill;
  - the **consent tick**: "শিক্ষার্থী তাঁর নাম, ছবি ও গল্প এই সাইটে দেখানোর সম্মতি দিয়েছেন". It is required for the first
    publish; after that the panel shows who confirmed it and when.
  - Publish and Hide buttons;
  - a featured `switch.tsx`, disabled until the story is published and while 6 are already featured.
- **Live preview:**
  - renders the real `SpotlightSlide` and `StoryTile` (exported from the landing file) inside a dark band frame;
  - a bn/en pill toggle switches the preview language.
- **Leaving with unsaved edits:** `unsaved-changes-dialog.tsx`.
- **Field errors:** mapped onto their fields, with a toast in the prep-tracks `fixFields` wording.
- **Delete:** a `ConfirmDialog`, Master Admin only.

## 5. Web files

### New files

| File | What it holds |
|---|---|
| `web/src/lib/api/content/success-stories.ts` | Types `StoryTrack`, `PublicStory`, `StaffStory`, `StoryInput`; hooks `useSuccessStories`, `useStaffSuccessStories`, `useStaffSuccessStory`, `useCreateStory`, `useUpdateStory`, `useStoryPhoto`, `usePublishStory`, `useHideStory`, `useFeatureStory`, `useReorderStories`, `useDeleteStory`; `loadStaffStoryPhoto`; `storyText(story, field, locale)` with Bangla fallback; keys under `["success-stories", ...]` |
| `web/src/components/student/landing/success-stories.tsx` | the homepage segment, and the exported `SpotlightSlide`, `StoryTile`, `StoryTallies` |
| `web/src/components/student/landing/use-rotation.ts` | auto-advance, pause and swipe hook |
| `web/src/components/student/landing/count-up.ts` | `useCountUp`, moved out of `numbers.tsx` |
| `web/src/components/content/stories/stories-page.tsx` | the full page |
| `web/src/components/content/stories/story-dialog.tsx` | the story dialog |
| `web/src/components/content/stories/story-photo.tsx` | `<StoryPhoto story size variant>`: lazy, `decoding="async"`, width and height set to avoid layout shift, initials fallback |
| `web/src/app/(site)/success-stories/page.tsx` | route and metadata |
| `web/src/components/staff/site/success-stories-list.tsx` | staff list |
| `web/src/components/staff/site/success-story-editor.tsx` | staff editor |
| `web/src/components/staff/site/story-focus-picker.tsx` | focus-point picker |
| `web/src/app/(staff)/staff/success-stories/page.tsx`, `new/page.tsx`, `[id]/page.tsx` | staff routes |
| `web/src/i18n/messages/{en,bn}/successStories.ts` | the `successStories` messages |

### Changed files

| File | Change |
|---|---|
| `landing/landing-page.tsx` | render `<SuccessStories />` between `<Upcoming />` and `<Steps />` |
| `landing/numbers.tsx` | import `useCountUp` from `count-up.ts` (no behaviour change) |
| `app/globals.css` | add `--honour` (site light and dark), `--color-honour` and the 4 keyframes |
| `shell/staff-nav.ts` | the new nav key and entry |
| `shell/site-menu.tsx` | `navExtra` entry and phone drawer item |
| `i18n/messages/index.ts` | register `successStories` for both languages |
| `i18n/messages/{en,bn}/common.ts` | `nav.successStories` |
| `i18n/messages/{en,bn}/landing.ts` | `navStories` |

**Not touched:** `landing/courses.tsx`, which belongs to 1ee593ac.

### i18n keys (`successStories.*`)

The Bangla is written as natural Bangla, not a literal translation, and reuses words the site already has ("প্রকাশ করুন",
"লুকান", "মুছুন", "ছবি বাছুন").

| Key | Bangla | English |
|---|---|---|
| `landing.eyebrow` | আমাদের গর্ব | Our pride |
| `landing.title` | সাফল্যের গল্প | Success stories |
| `landing.subtitle` | SYMAM LAW-এ প্রস্তুতি নিয়ে যাঁরা আজ বিচারক ও আইনজীবী | Former students who are now judges and advocates |
| `landing.seeAll` | সব গল্প পড়ুন | Read all stories |
| `landing.readMore` | পুরো গল্প পড়ুন | Read the full story |
| `landing.pause` | থামান | Pause |
| `landing.play` | চালু করুন | Play |
| `landing.slideOf` | {total}টির মধ্যে {n} | {n} of {total} |
| `landing.tileLabel` | {name}, {title}: গল্পটি পড়ুন | {name}, {title}: read the story |
| `track.BJS` | বিচারক | Judges |
| `track.BAR` | আইনজীবী | Advocates |
| `track.OTHER` | অন্যান্য | Others |
| `filter.BJS` / `filter.BAR` | বিজেএস / বার কাউন্সিল | BJS / Bar Council |
| `rank` | মেধাক্রম {n} | Merit position {n} |

Also needed, in both languages:

- `page.*`: title, lead, all, year, empty, emptyBody;
- `dialog.*`: prev, next, close;
- `staff.*`: the list, editor, consent, toast and error strings named in section 4.

## 6. Tests to write later (none run now)

### API

- **New `site/content/SuccessStoryIT`:**
  - create, update and upload a photo (both files exist);
  - publishing is refused without consent, then allowed with it;
  - the public list shows the story, and its photo answers 200;
  - after hide, the public photo answers 404;
  - the 6-featured limit;
  - order needs every id exactly once;
  - a System Admin can do everything except delete (403), and the Master Admin's delete removes the files after commit;
  - the English pairing rule, length limits and small photos are refused;
  - a student gets 403 on staff routes;
  - every action writes its audit row.
- **New test for the `ExamImageProcessor` overload.**
- **`AuthorizationTest.grantsMatchThePhaseMatrix`:** add asserts that MASTER_ADMIN and SYSTEM_ADMIN have
  `SUCCESS_STORY_EDIT`, that SYSTEM_ADMIN does not have `SUCCESS_STORY_DELETE`, and that INSTRUCTOR has neither.

### Web (vitest)

- **`tests/success-stories/landing-segment.test.tsx`:**
  - the segment is hidden on 404, on error and on an empty list;
  - the featured story is picked, with the fallback when none is featured;
  - the marquee shows only with 6 or more photos, and its duplicate copy is `aria-hidden`;
  - the pause button works;
  - with reduced motion there is no auto-rotation;
  - tallies count per track and use Bangla digits.
- **`tests/success-stories/stories-page.test.tsx`:**
  - filter pills update the URL;
  - stories group by year;
  - `?story=` opens the dialog;
  - the empty state shows.
- **`tests/success-stories/staff-editor.test.tsx`:**
  - field errors land on their fields;
  - publishing needs consent;
  - the featured switch is disabled at 6;
  - System Admins do not see delete;
  - the focus picker works by click and by arrow keys.
- **`tests/success-stories/messages.test.ts`:** en and bn have the same keys, following `tests/reviews/messages.test.ts`.

### Existing tests that change

- **`api/.../common/audit/AuditLogIT.java`:** add the 14 operations to `API_OPERATIONS` under
  `// Success stories (V125)`. Until then `openApiMatchesImplementedEndpoints` fails.
- **`web/tests/s1-b/staff-nav.test.ts`, line 98:** the website list becomes
  `[..., "prepTracks", "successStories"]`.
- **`web/tests/landing/site-menu.test.tsx`:** add `{ label: "Success Stories", href: "/success-stories" }` to `ENTRIES`,
  after Blog.
- **Landing tests:** no change expected. `mockApi` answers 404 for unknown routes, and the segment hides on error.
- **`tests/staff-ui-clean/nav-by-role.test.tsx`:** check whether it counts the website items.
- **`web/scripts/check-openapi-types.mjs`:** adding the new paths is optional.

## 7. Build order and file ownership

| Stage | Who | Owns | Work |
|---|---|---|---|
| 1. API | Agent A | everything under `api/` | (1) migration; (2) `Permissions` and `SuccessStoryPermissionContributor`; (3) `ExamImageProcessor` overload and `StoryPhotos`; (4) `SuccessStoryService` (split staff/public if it grows past ~450 lines) and `SuccessStoryController`; (5) `AuditLogIT`, `AuthorizationTest` and `SuccessStoryIT`, written but not run |
| 2. Web data | Agent B | **all i18n files**, `lib/api/content/success-stories.ts` | Can start right away from the contract in section 3.3. The other agents do not edit message files; B lands the full key list from section 5 first. |
| 3a. Public UI (after B) | Agent C | `landing/success-stories.tsx`, `use-rotation.ts`, `count-up.ts`, the `numbers.tsx` import, `landing-page.tsx`, `globals.css` (C alone), `content/stories/*`, `app/(site)/success-stories/page.tsx`, `site-menu.tsx`, `tests/landing/site-menu.test.tsx` | Uses the frontend-design skill. Takes a screenshot of the current landing first, including the new course pills, and matches their pill style. |
| 3b. Staff UI (after B, parallel with C) | Agent D | `components/staff/site/success-*.tsx`, `story-focus-picker.tsx`, `app/(staff)/staff/success-stories/**`, `staff-nav.ts`, `tests/s1-b/staff-nav.test.ts` | Imports `SpotlightSlide` and `StoryTile` from C for the preview, using a placeholder until C lands them. This is the only dependency between agents. |
| 4. Integration | Orchestrator | — | `tsc` and lint; tests only when Shahriar says. Seed 8–10 sample stories in **`coaching_center_sample` only**, never real judges without consent. Browser check on desktop and phone, in both themes and with reduced motion. |

## 8. Release notes

- **Migration number.** Take the next free number at merge time.
  - Production is at V124 (`V124__client_round.sql`).
  - The student-app line (`app/integration`) holds `V124__app_orders.sql` and `V125__app_devices_and_notice_pushes.sql`.
    It must renumber both.
  - Whichever releases first takes V125. If the app lands first, this migration becomes V127.
  - Never leave a gap that a lower number fills later, because Flyway's default `outOfOrder=false` refuses it.
  - Only the file name and the AuditLogIT comment carry the number.
- **Feature flag: none recommended.**
  - The segment and the page hide themselves when nothing is published, like Reviews, Featured, the homepage videos and the
    prep tracks.
  - The client can stage stories as hidden.
  - A `NEXT_PUBLIC_*` flag would be one more build variable to forget. The 22 Nov build without
    `NEXT_PUBLIC_OFFLINE_ADMISSION` hid offline admission for about 15 h.
- **Rollback.**
  - API: redeploy the previous jar. The new table is ignored, and Flyway ignores applied future migrations by default
    (`*:future`).
  - Web: redeploy the previous build.
  - Stories and photos stay in place, and there is no data to undo.
- **Release checks.**
  - A published story with a photo shows on `/`, on `/success-stories` and in the dialog.
  - A hidden story disappears within 5 minutes, and its photo answers 404.
  - The System Admin and Master Admin menus are right, and the Master Admin can delete.
- **Build flags.** As always, build with `NEXT_PUBLIC_OFFLINE_ADMISSION=1` and the other existing flags. This feature adds
  none.

## 9. Questions for Shahriar (each with the default the plan uses)

1. **Serving judges and the Supreme Court circular (25 Aug 2026).** The circular bars judicial officers from letting their
   name, title or photo promote commercial coaching. Should the client feature serving judges at all?
   *Default: build it with a required consent tick, and the client decides whom to publish. Raise the circular with the
   client before any real judge goes live.*
2. **Photo required to publish?** *Default: yes. The design rests on portraits.*
3. **Is English optional?** *Default: Bangla is required and English is optional, falling back to Bangla on screen. Once any
   English is entered, the English name and title become required.*
4. **May System Admins delete stories?** *Default: no, because the platform reserves `*_DELETE` for the Master Admin. System
   Admins hide stories instead.*
5. **Where does the segment go on the homepage?** *Default: between "Upcoming exams" and "How to start". The alternative is
   right after the figures card.*
6. **Gold `--honour` highlight on the stories band only?** *Default: yes. It is one token and easy to swap for the blue
   accent.*
7. **A full page at `/success-stories`, linked from the "More" menu?** *Default: yes, labelled "সাফল্যের গল্প".*
