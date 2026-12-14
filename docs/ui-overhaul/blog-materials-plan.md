# Blog, Materials and header capitals: plan

12 Dec 2026. Branch `feat/ui-overhaul` (worktree `F:\cc-wt\ui-overhaul`). **Plan only: nothing is built until Shahriar says go.**

The request has three parts:

1. Every header label starts each word with a capital ("Admission Form").
2. A Blog with written posts and video posts, reactions and sharing, managed from the admin side.
3. A Materials page of PDFs, titled and described in both languages, managed from the admin side.

## 1. What exists today

- **Header:** the menu items are Exams (MCQ, Written), Courses, Packages, Admission form, Materials, Extra (Notices, Blog), then Log in / Sign up. The labels come from `landing.ts` and `common.ts`, in sentence case.
- **Blog, Materials, Media, Resources, Publications:** all five are "coming soon" pages. Blog and Materials are the two on the menu.
- **The `library` package and the `materials` table in the API:** these come from the old course system. They hold lecture files and books, with no public pages. They don't fit public study PDFs, so the plan uses new tables and leaves the old ones alone.
- **Parts that can be reused as they are:**
  - **Notice board:** the model for drafts, publishing and permissions. System Admins write and the Master Admin publishes, under `SITE_NOTICE_EDIT` and `SITE_NOTICE_PUBLISH`. Notices also have photo and PDF uploads.
  - **Rich text:** the Tiptap editor (`rich-text-editor.tsx`), with headings, bold, italic, underline, lists, alignment and links. The server cleans the HTML with `RichTextSanitizer` (OWASP).
  - **PDF handling:**
    - PDF uploads check that the file really is a PDF (`PdfUploads`).
    - Large PDFs get a smaller copy for viewing (`PdfViewCopies`).
    - The in-page PDF viewer (`components/pdf`) is the one fixed on 22 Nov.
  - **YouTube:** the homepage video already reads a YouTube link, shows YouTube's still image and opens the player only when pressed.
  - **Link previews:** the course page already builds the preview that Facebook and WhatsApp show (`generateMetadata`). Article pages can do the same.
- **Footer:** it already has Facebook and YouTube links (an old Facebook page and one YouTube video). Section 3.1 says what to do about them.

## 2. Header capitals (small, web only)

English labels in the site header and the phone menu become title case:

- Exams, MCQ, Written, Courses, Packages, **Admission Form**, Materials, Extra, Notices, Blog;
- **Log In / Sign Up**, Dashboard, My Courses and any other header label that has two words or more.

Bangla has no capitals, so nothing changes there. Only header labels change. The same words elsewhere, such as page titles and buttons, keep sentence case unless you want them changed too.

## 3. Blog

### 3.1 What visitors see

**`/blog`, the blog home:**

- **A navy band at the top**, in the same family as the homepage hero, holding:
  - the headline, e.g. "Law, explained" / "আইন, সহজ ভাষায়";
  - two or three lines on what the blog is for: explanations of legal topics, the courts and the legal profession, and exam-focused notes for BJS and Bar Council candidates;
  - **two follow buttons, "Follow on YouTube" and "Follow on Facebook"**. Until the client sends the links, they show as disabled with "Link coming soon". The links will live in one place in the code, so adding them later is a one-line change. The footer's current Facebook and YouTube links stay as they are unless you want them to use the same links.
- **A switch: All / Articles / Videos**, plus a search box. Both are kept in the address, so a filtered list can be shared.
- **The posts, newest first.** A post can be pinned to the top. The list loads 12 at a time with a "Load more" button.

**An article card** shows:

- the cover image if there is one, otherwise a plain navy panel with the title;
- the title, the short description (if any) and the date;
- an estimate of reading time.

The card opens the article page.

**A video card** shows:

- a big YouTube thumbnail with a play button;
- the title, the short description (if any) and the date.

Clicking the thumbnail or the title opens the video on YouTube in a new tab, as asked. Because a video has no page of its own, its reaction and share buttons sit on the card.

**`/blog/<id>`, the article page:**

- the cover, the title, the date and the reading time;
- the main content, in the page's typography with comfortable line length;
- the reaction and share buttons;
- three more recent posts at the bottom.

A shared link shows a proper preview (title, description, cover), built the same way as the course page.

### 3.2 Reactions (decided: anyone can like)

There is one reaction button, a heart with a count: "Like". Clicking it again takes the like back. Visitors can like without signing in.

- **Remembering who liked what:**
  - A visitor's browser keeps a random id, which is sent with each like.
  - A signed-in user's like is tied to their account, so it follows them across devices.
  - Each post counts one like per browser or account.
- **Rate limit:** at most 30 likes per hour from one network address. Anything above that is refused quietly, and the count doesn't move.
- **What it can't stop:** someone clearing their browser can like again. That is acceptable for a like count. The staff list shows the count but treats it as a rough signal.

### 3.3 Sharing (no external API needed)

A Share button opens a small menu:

- **Facebook, WhatsApp, X, LinkedIn, Telegram:** the standard share links. None of them needs an API key.
- **Copy link.**
- **More… (phones):** the phone's own share sheet (the Web Share API). It covers Instagram, Messenger, IMO and any other app installed on the phone.

What gets shared:

- **Video post:** the YouTube link of that video, as asked.
- **Article:** the article's page link.

**Later items:**

- **Instagram:** it has no web link for sharing, so it is reachable only through the phone share sheet. A direct Instagram button isn't possible without Instagram's own app integration.
- **A Messenger button on desktop:** it needs a Facebook App ID from the client. Until then, Messenger works through the phone share sheet.

### 3.4 Admin side

A new staff sidebar group, **"Website"**, holds Notice board, Blog, Materials and Homepage video. Today these sit under Admin.

**`/staff/blog`:**

- a table of posts with columns for type, title, status (Draft / Published / Hidden), date, likes and pinned;
- filters for type and status;
- a "New article" button and a "New video" button.

**The article editor:**

- language: English or Bangla, picked per post (decided). The post shows to everyone with a small language tag.
- title (required) and short description (optional);
- cover image (optional; JPEG, PNG or WebP up to 5 MB). It is resized and stripped of location data, as notice photos are.
- main content (required), in the rich text editor. Two additions to the editor are proposed: a quote block and in-text images. If you'd rather keep the editor as it is now, say so; in-text images are the bigger change.

**The video editor:**

- the YouTube link (required), with the thumbnail shown as soon as the link is pasted. Shorts and youtu.be links are accepted too.
- title (required);
- short description (optional).

**For both kinds of post:**

- Buttons: Save draft, Publish, Hide, Pin / Unpin and Delete.
- Who can do what follows the notice board:
  - Master Admin and System Admin write and edit drafts;
  - the Master Admin publishes, hides and deletes.
  - Both admins could be allowed to publish instead, if you want.
- Every action is written to the audit log.

### 3.5 Data (one new migration, V116)

- **`blog_posts`:**
  - id and kind (ARTICLE / VIDEO);
  - language (EN / BN), title, short description and main content, all in that one language;
  - the cover file, or the YouTube video id;
  - status, pinned, published_at;
  - created and updated by and at, and a soft delete.
  - An article must have content, and a video must have a YouTube id.
- **`blog_likes`:** post, user (for signed-in users) or the browser's random id (for visitors), a hash of the network address for the rate limit, and the time. Each post allows one like per user and one per browser id.

**API:**

- **Public:**
  - `GET /api/v1/blog/posts?kind=&q=&page=`
  - `GET /api/v1/blog/posts/{id}`
  - `GET /api/v1/blog/posts/{id}/cover`
- **Likes, open to anyone:** `PUT` / `DELETE /api/v1/blog/posts/{id}/like`. A visitor's browser id goes in a header.
- **Staff:** `/api/v1/staff/blog/posts…`, for create, update, publish, hide, pin, delete and cover upload.

The HTML of the main content is cleaned on the server before it is saved.

## 4. Materials

### 4.1 What visitors see

**`/materials`:**

- a short heading and description;
- a search box;
- a topic filter: a short list the admins manage (decided);
- the PDFs as rows or cards.

Each item shows:

- a PDF icon;
- the title and description in the page's language;
- the topic, the file size and the date;
- **Open**, which shows the PDF in the page with the existing viewer;
- **Download**, which gets the original file.

Anyone can open and download, with no sign-in (decided).

### 4.2 Admin side

**`/staff/materials`**, in the Website group:

- **The list:** filters for topic and status; drag or up/down arrows to set the order.
- **Each item has:**
  - title in English and Bangla (both required);
  - description in English and Bangla (both optional);
  - topic. The topics themselves are managed in a small dialog on the same page.
  - the PDF itself, up to 50 MB, with the same "is it really a PDF" check as other uploads. A smaller copy is made for viewing, as elsewhere.
- **Buttons:** Save draft, Publish, Hide, Replace PDF and Delete.
- **Permissions and audit log:** same as the blog.

### 4.3 Data

V116, the same migration as the blog:

- **`site_materials`:**
  - titles and descriptions in both languages;
  - topic and position;
  - the stored file's name, original name, size and type;
  - status, published_at, created and updated by and at, and a soft delete.
- **`site_material_topics`:** titles in English and Bangla, and a position. A topic that still has materials can't be deleted.

**API:**

- **Public:**
  - `GET /api/v1/materials?topic=&q=`
  - `GET /api/v1/materials/{id}/file`, for opening the PDF in the page (the smaller viewing copy when there is one);
  - `GET /api/v1/materials/{id}/download`.
- **Staff:** `/api/v1/staff/materials…`

## 5. Stages

Each stage ends with a type check, lint, targeted tests and screenshots in light, dark and phone views, in both languages.

1. **Header capitals**, and the staff "Website" group.
2. **V116 and the blog API**, with integration tests written. They can't run here without Docker.
3. **Admin blog pages:** list, article editor, video editor.
4. **Public blog:** home, cards, article page, likes, share menu, link previews.
5. **Materials:** API, admin pages, public page.
6. **Sample data in the sample database:** 4 articles (2 with covers), 4 videos, 6 PDFs across topics. Then a production build check with the release flags.

## 6. Decisions (12 Dec)

1. **Likes:** anyone can like, without signing in (section 3.2).
2. **Blog language:** each post is written in one language, chosen by the writer, and shown to everyone with a language tag.
3. **Materials access:** anyone can open and download, with no sign-in.
4. **Materials grouping:** a topic list that the admins manage.

Still to confirm when you say go:

- **Publishing:** the Master Admin publishes, as on the notice board, or both admins do.
- **The editor:** adding a quote block and in-text images, or keeping it as it is.

## 7. Later items (not in this build)

- The YouTube and Facebook follow links, once the client sends them.
- A Messenger share button on desktop (needs a Facebook App ID).
- Direct Instagram sharing (not possible on the web; phones use the share sheet).
- View counts, comments, and blog categories or tags, if the client wants them later.

## 8. Deferred test segment (run later, when Shahriar says go)

Not run yet. Keep these for the test pass; no test runs until then.

- **PDF full screen, inline placements.** The viewer's full-screen overlay was checked only in a dialog (materials). Check it in the placements that have no dialog: course PDF, batch page, paper views, question paper panel, exam preview, module page, routine section, result page.
- **Drawer.** The drawer's slide-in animation uses fill-mode `both`, the same pattern that trapped the dialog's full-screen viewer. No viewer sits in a drawer today. Change it to `backwards` and check a viewer inside a drawer if one is ever added.
- **Component tests** for the table hover bar (now on the first cell), the dialog centring (auto margins, no translate), and the blog banner image.
- **Integration tests** `AuditLogIT` and `LmsPackageOrderIT` (need Docker, not available here).
