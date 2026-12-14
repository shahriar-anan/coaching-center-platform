# Homepage redesign plan (12 Dec 2026)

Status: **plan only, awaiting Shahriar's go.** Header and footer stay as they are.

Screenshots behind this plan (both sites, desktop 1440 px and phone 390 px), taken with Playwright on 12 Dec:
`C:\Users\HP\AppData\Local\Temp\claude\s\285859852190\scratchpad\shots\` (`dj-desk-*`, `dj-phone-*`, `our-desk-*`, `our-phone-*`).
Our page was shot against the sample database, so test names and missing course covers show.

## 1. What De Jure's homepage does, top to bottom

| # | Section | What makes it work |
|---|---|---|
| 1 | Hero | Warm cream background, faint line pattern, gold wash from the left. Big two-line headline, one lead line, a phone/email box with one button. Photo slider on the right: big rounded corners, caption strip, pill dots under it. |
| 2 | Statistics card | White card overlapping the hero's bottom edge, deep soft shadow, 7 coloured figures with a big dark "+", bold label, thin dividers. |
| 3 | Two tracks | "BJS preparation" and "Bar Council preparation": two big saturated cards side by side, white heading, 7 gold-tick points each, the body's logo in a white disc top-right, a round gold arrow button bottom-right. |
| 4 | Courses | Pale rounded container across the page. Large centred heading with an icon, short subtitle. Image-led cards: banner image, title, one-line summary, struck-out old price + price, small coloured tags (live, batch, months, paid), "seats left" tag, two buttons (Enrol, Details). |
| 5 | Success stories | Two rows of testimonial cards sliding slowly in opposite directions: photo, name, title (e.g. Assistant Judge), stars, one-line quote. |
| 6 | Real world | Cream band, tilted photo frames in a collage (some of their images are broken). |
| 7 | Gallery | Centred heading, tab pills (Academy activities / Seminars), masonry photo grid with caption strips. |
| 8 | Help cards | "Talk to our counsellors" card with a person cut-out and a big phone button; "Free video library" card; "Official Facebook group" card with a mock of the group. |
| 9 | App banner | Full-width gold rounded banner, store buttons, phone in a hand. |

Their weak spots, which we should not copy: test courses on the live page, broken images in the collage, an English heading in a Bangla page, and a courses grid of 16+ cards that makes the page very long.

## 2. Our homepage today (what the screenshots show)

1. **Hero.** Flat grey-blue background. "SYMAM LAW" above the headline repeats the header. "Online batches / Offline batches" look like buttons but do nothing. The MCQ/Written tiles use clip-art icons (an EXAM stamp, a blue document) that clash with the rest. The chevron-cut photo looks dated; the "Call now" box covers it. On phones the photo comes after everything and fills a whole screen.
2. **Statistics.** Better than before but the border is too dark. Our figures are small (4 instructors, 6 courses) and read weak beside 877 students. Decide whether low figures show at all.
3. **Exams.** Grey cards on white, tiny clip-art, a heavy full-width gold "Explore" button in every card, "1 packages" (plural bug), an orphan card on its own row.
4. **Packages.** One card alone in the middle; "See all" floats far right, away from its heading.
5. **Courses.** With no cover image the card is a solid red block. Needs a designed fallback cover.
6. **How to start.** Heading is left-aligned while every other heading is centred. Three boxed cards.
7. **Upcoming exams and Reviews.** Hidden in the sample data (no upcoming exam, no featured review). They show in production when there is data.
8. **Contact.** A boxed three-column block that repeats what the footer already says (phones, address, hours, email).
9. **Closing call to action.** Navy band directly above the navy footer, so the two run together.
10. **Whole page.** Section headings are small (24 px); backgrounds switch between grey-blue and white with no rhythm; every section is "centred title, gold bar, cards".

## 3. Design direction

Subject: a law-exam coaching school in Bangladesh (BJS judiciary and Bar Council). Audience: law graduates and students, mostly on phones, reading Bangla first. The page's job: get a visitor to the right exam or course, and trust us enough to sign up.

**Palette** (all through theme variables, light and dark; no hex in components):
- Navy `--band` (existing): the tracks cards, the closing band.
- Gold `--accent` (existing): one action per section, ticks, the overlapping figures' "+".
- Warm paper, new `--surface-warm` (light: about #FBF6EA; dark: a deep navy-brown): hero and one container section, as De Jure's cream.
- Card white `--card` and page `--bg` (existing).
- Text `--text`, muted `--muted` (existing).

**Type:** keep the site's Hind Siliguri / Noto Sans Bengali and the Latin face. Section headings go from 24 px to 30 px (phone) / 40 px (desktop), bold, tight line height; a one-line subtitle at 18 px. No all-caps labels, no eyebrow over every heading.

**The one bold thing:** the two-tracks block (BJS / Bar Council) in deep navy with gold ticks. Everything around it stays quiet.

**Motion:** the figures count up once when the statistics card first shows; the reviews rows drift slowly (paused on hover, still under reduced motion). No fade-up on every section: the current scroll reveals on the homepage come out.

**Layout rhythm:** a section heading block is centred; content is a 1200 px column; backgrounds go warm hero → white → warm container → white → navy closing. Phone first: the hero photo moves under the headline and shrinks to a 4:3 frame.

## 4. Section plan (new order)

```
[Hero ─ warm paper, gold wash, line pattern]
  Headline / lead / [Browse exams] [Create account]     ┌──────────────┐
  small line: phones                                    │ photo slider │
                                                        └──── • ─ • ───┘
      ┌───── statistics card, overlapping the hero edge ─────┐
      │ 877+ Students │ 9+ Live exams │ 6+ Courses │ 4+ Inst. │
      └──────────────────────────────────────────────────────┘
[Two tracks ─ white]
  ┌── BJS preparation (navy) ──┐ ┌── Bar Council preparation (navy) ──┐
  │ ✓ point … (5–6)        (↗) │ │ ✓ point … (5–6)                (↗) │
  └────────────────────────────┘ └────────────────────────────────────┘
[Exams ─ white]  MCQ | Written toggle → category rows (icon, name, count, from-price, ›)
[Courses and packages ─ warm rounded container]  tabs: Courses | Packages
  image-led cards, tags, seats left, [Enrol] [Details], max 6 then "See all"
[Upcoming live exams ─ white]  date tiles in a row, countdown on the nearest
[How it works ─ white]  3 numbered steps on one line with a connecting rule, payment logos under
[Success stories ─ white]  two drifting rows of review cards (photo, name, title, stars, quote)
[Help cards ─ white]  Talk to us (phones + WhatsApp) │ Facebook group │ Free resources (YouTube)
[Closing ─ gold band]  "Start preparing today" + [Create account] ─ gold, so it parts from the navy footer
[Footer ─ unchanged]
```

Section by section:

1. **Hero.** Remove the brand eyebrow and the inert chips. Headline and lead stay (copy can be tightened). Two buttons: "Browse exams" (gold) and "Create account" (outline). Phones on one small line. Right side: a rounded photo frame with a 3–5 photo slider and pill dots (one photo works too, with no dots). Background: warm paper with a gold wash from the left and a faint line pattern drawn in CSS.
2. **Statistics.** Keep the overlapping card; lighter border, count-up once, figures in theme colours. Option: hide a figure under a threshold you choose.
3. **Two tracks (new).** BJS and Bar Council cards, each with 5–6 short points and a round gold arrow to its exam category. I draft the points in natural Bangla and English for your approval.
4. **Exams.** The MCQ/Written toggle stays. Categories become clean rows/cards with a lucide icon (no clip-art), count, "from" price and a chevron; the whole card is the link; no gold button per card. Fixes "1 packages".
5. **Courses and packages.** One warm container with Courses | Packages tabs; image-led cards with De Jure's tag row and two buttons; a designed fallback cover (navy with the scales mark and the title) instead of the solid colour; at most 6 cards, then "See all".
6. **Upcoming live exams.** Date tiles in a horizontal row (scroll on phones), the nearest with a countdown.
7. **How it works.** Three steps on one line joined by a rule (a real sequence, so numbers fit); payment logos under it.
8. **Success stories.** Featured reviews from the admin, in two slowly drifting rows like De Jure; photo or initials, name, title, stars, short quote. Hidden when none are featured (as now).
9. **Help cards (replaces Contact).** Talk to us (two phones, WhatsApp button), Facebook group (join button), Free resources / YouTube. Address and hours stay in the footer only.
10. **Closing.** Gold band with one line and one button.

Left out unless you have the photos: De Jure's "real world" collage and the gallery.

## 5. What I need from Shahriar

- Hero photos (3–5, landscape, good resolution). Without them: the one classroom photo.
- The BJS and Bar Council points: approve my draft, or send your own.
- Facebook group link and YouTube channel link for the help cards.
- Low figures: show all four, or hide any under a number you choose?
- Featured reviews in production: are some marked featured? (The section hides itself otherwise.)

## 6. Build and check

- No new npm packages: slider, count-up and drifting rows are small CSS/React pieces.
- One new theme token (`--surface-warm`) in all six palette blocks.
- Build section by section in `web/src/components/student/landing/`; after each, Playwright screenshots at 1440 and 390 px, light and dark, compared with De Jure's.
- Then tsc, eslint, the landing tests (updated where the markup changes), and a full suite at the end.
