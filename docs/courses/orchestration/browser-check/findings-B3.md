# Findings B3

### B3-01  Course cards show teacher names only, no teacher photos
- Severity: bug
- Where: http://localhost:3000/courses · role visitor · desktop · en
- Steps: 1. Open /courses as a visitor (no sign-in). 2. Look at the QA Course A card (teachers QA Teacher One, QA Teacher Two).
- Expected: Cards show the teachers with photos (plan section 4, B3 step 1).
- Actual: The card lists "QA Teacher One, QA Teacher Two" as text. No image is rendered for either teacher on the card (the page has no teacher images; the only course images are the cover and the logos).
- Evidence: shotsB3-1-catalogue-desktop-en.png; DOM check: no <img> for the teachers on /courses
- Notes: Not checked whether the teacher photo URL itself works (B1-01 cause is the relative LMS file URL on port 3000; a photo would probably be the same). Guess only: the card component does not render teacher photos at all.

### B3-02  Course page shows the payment options without their due dates
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · role visitor · desktop · en (About tab, "How to pay")
- Steps: 1. Open /courses as a visitor. 2. Open QA Course A. 3. Click the About tab. 4. Read "How to pay".
- Expected: Both options shown with their parts and dates (plan B3 step 2). Fixed-date option shows each part with its date; two-parts option shows when the second part is due.
- Actual: "Two parts: ৳2,250.00 + ৳2,250.00" and "Fixed dates: ৳3,150.00 + ৳1,350.00" with no dates at all. A student cannot see when each part is due before buying. (B1 step 12's preview did show the dates: 30 Nov, 30 Dec, 20 Dec.)
- Evidence: shotsB3-2-about-tab-desktop-en.png
- Notes: The dates appear in the checkout preview (B4 step 1 to check). Not checked on the instalment list of the student's own enrolment yet.

### B3-03  Course page HTML has no og:image (link preview has no picture)
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · raw HTML (bc.html) · no role
- Steps: 1. Fetch http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (bc.html). 2. Look for og:image and twitter:image in the head.
- Expected: og:title, og:description and og:image for the course (plan B3 step 3).
- Actual: og:title "QA Course A" and og:description "QA short summary, changed by System Admin." are present, and twitter:card/title/description. No og:image and no twitter:image tag at all, though the course has a cover (uploaded in B1 step 5).
- Evidence: bc.html output (status 200, 33,919 characters); the cover itself 404s on port 3000 (B1-01)
- Notes: Guess only: the metadata builder skips the cover because its address is the relative LMS file URL. The YouTube id jNQXAC9IVRw is NOT in the HTML: pass. The only youtu.be link in the HTML is the site footer's own channel link (youtu.be/ZmrfDj6T5R4), not the course's.

### B3-04  Course header line with the access text moves between tabs
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · role visitor · desktop · en (Reviews tab)
- Steps: 1. Open QA Course A as a visitor. 2. Click Reviews.
- Expected: The title, summary and the line "5 classes · 12 minutes · 365 days of access" stay in place when the tab changes.
- Actual: On the Reviews tab the summary moves down and the "365 days of access from enrolment" text sits on a line of its own, offset from "5 classes" and "12 minutes". On Routine the access text is also offset. On Classes and exams and About it sits in line.
- Evidence: shotsB3-2-reviews-tab-desktop-en.png; shotsB3-2-routine-tab-desktop-en.png
- Notes: Layout only. Seen at desktop width.

### B3-05  Visitor who clicks the free class gets a generic error box, not a sign-in prompt
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/learn/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee · role visitor (signed out) · desktop · en
- Steps: 1. Open /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 as a visitor (no sign-in). 2. Click the "QA Free Class" row ("Free, sign in to watch").
- Expected: Asked to sign in: no player, no error (plan B3 step 4).
- Actual: The learn page opens with a red box "Try again. If the problem stays, come back in a little while." and a Try again button. No sign-in prompt, no player. The page's only API call, GET /api/v1/me/lms/items/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee, answers 401 UNAUTHENTICATED (an expected refusal for a signed-out visitor, but the page does not turn it into a sign-in prompt).
- Evidence: shotsB3-4-visitor-free-click-desktop-en.png; console: "Failed to load resource: the server responded with a status of 401 ()"; network: GET http://localhost:8092/api/v1/me/lms/items/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee -> 401 UNAUTHENTICATED
- Notes: Checked the 'Log in' and 'Sign up' buttons are in the header; not clicked.

### B3-06  Signed-in student who opens or reloads a class page gets "Try again" error on the first load
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/learn/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee · role student1 · desktop · en
- Steps: 1. Sign in as student1 (fresh login). 2. Type /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/learn/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee in the address bar and press Enter (or reload the page). 3. Wait 3 s.
- Expected: The class page loads the player with the student's progress (plan B3 step 7 and step 5).
- Actual: The page shows the red box "Try again. If the problem stays, come back in a little while." with a Try again button, not the player. The first request GET /api/v1/me/lms/items/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee answers 401 UNAUTHENTICATED ("Authentication is required.") although the student is signed in. Clicking Try again then loads the player normally. Reproduced 2 of 2 (direct load and reload). Going to the class by clicking inside the site (course page, then the class row) works with no error.
- Evidence: shotsB3-5-hardload-1-desktop-en.png; shotsB3-5-reload-1-desktop-en.png; shotsB3-5-after-try-again-desktop-en.png; console: "Failed to load resource: the server responded with a status of 401 ()"; network: GET http://localhost:8092/api/v1/me/lms/items/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee -> 401 UNAUTHENTICATED
- Notes: Guess only: the page asks for the item before the sign-in is restored after a full page load (the first request goes without the session). Not checked for the visitor case (expected refusal there: B3-05 is about the message). A reload of the learn page is what B3 step 7 does, so step 7 is blocked by this until the Try again click.

### B3-07  Mark as done counts on the class page but the course page still says 0 done
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (course page) and /learn/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee · role student1 (not enrolled in QA Course A) · desktop · en
- Steps: 1. Sign in as student1; open QA Course A and the QA Free Class; press Play; then Mark as done. 2. Open /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 again (fresh load) and read the chapter header and the progress line.
- Expected: The course page counts the class as done (plan B3 step 7: "the course page counts it").
- Actual: The class page header shows "1 of 8 · 1 of 8 done" and the item shows Done. The course page shows "QA Chapter 1 · 8 items, 0 done" (the same after a second load and with the mouse moved away). The API GET /api/v1/me/lms/items/<free item> says done true, watchedPercent 3.
- Evidence: shotsB3-7-course-a-after-done-desktop-en.png; shotsB3-7-course-a-counts-2-desktop-en.png; shotsB3-7-marked-done-desktop-en.png; the course has 0 enrolments (read: lms_enrolments for course A = 0), so student1 is not enrolled
- Notes: Possible cause: course-page progress counts only enrolled students, while the class page counts any signed-in viewer of a free class. Not decided which is right; the two numbers disagree on the same screen flow. Re-check after an enrolment exists (B4 gives student6 one; student1 has none in this stage).

### B3-08  No "turn your phone" hint on the free class player at phone width (portrait)
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/learn/864d6a1d-ea1e-40b2-adc4-b1d0cf3db6ee · role student1 · phone 390x844 · en
- Steps: 1. Sign in as student1 on a 390x844 touch phone. 2. Open QA Course A, tap QA Free Class, tap Play, then the full screen button.
- Expected: The player fills the window, with a "turn your phone" hint on a narrow screen (plan B3 step 8).
- Actual: The player fills the window in full screen (portrait) and the strip with the name and phone stays visible above and below. No hint text is shown in portrait. Searched the page text for phone/rotate/landscape/turn: nothing.
- Evidence: shotsB3-8-phone-fullscreen-playing-phone-en.png
- Notes: Not tested in landscape (a headless browser cannot rotate). The hint may appear only in landscape or only at some widths; not decided.

### B3-09  Signed-in student sees "Sign in to buy" on the course page
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · role student1 (signed in, not enrolled) · desktop · en
- Steps: 1. Sign in as student1 (fresh login). 2. Open /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (QA Course A). 3. Read the button under the price (right column).
- Expected: A Buy button for a signed-in student who is not enrolled (the visitor sees "Sign in to buy"; the signed-in one should not be asked to sign in again).
- Actual: The button reads "Sign in to buy" while the header shows the student's name (সুমন). The API for the same student says enrolled false, so the button is not reflecting the signed-in state. Clicking was not tried (it may open the checkout; not clicked to avoid starting an order).
- Evidence: shotsB3-5-course-signed-in-desktop-en.png; API GET /api/v1/lms/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 as student1: enrolled false
- Notes: Not checked what the button does when clicked (not clicked, so no order is started).

### B3-10  Locked class rows on the course page do nothing when clicked and say nothing about buying
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · role student1 · desktop · en (Classes and exams list)
- Steps: 1. Sign in as student1. 2. Open /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308. 3. Click the row "QA Paid Class" (lock icon on the right).
- Expected: Each locked item with a Buy prompt (plan B3 step 9).
- Actual: Nothing happens on click; the page stays the same and no prompt opens. The lock icon is the only sign. The only buy prompt is the price box on the right.
- Evidence: shotsB3-9-paid-row-click-desktop-en.png; shotsB3-9-course-locked-rows-desktop-en.png
- Notes: The learn address of a locked class does explain it ("This part opens when you buy the course", with "See the course"): see step 9 result. The row click could go there or show the same sentence.

### B3-11  Course page for a signed-in student: the STUDY sidebar covers the left part of the page and the page scrolls sideways
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · role student1 · desktop 1366 · en
- Steps: 1. Sign in as student1 (fresh login, nothing else opened). 2. Open /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (QA Course A) by address or from the catalogue. 3. Look at the page without moving the mouse.
- Expected: The course page is fully visible: breadcrumb, title, tabs, class list and price box.
- Actual: The left STUDY sidebar (Dashboard, Courses, My courses, ...) is open over the page. It covers the breadcrumb (Home), the start of the title and tabs ("Classes and exams" cut to "and exams"), the start of every class row ("A Free Class", "ass · 12 minutes"), and the price box is cut at the right ("until 10 De"). The full-page screenshot is about 1443 px wide on a 1366 window (a sideways scroll). Still there after moving the mouse to the middle of the page. Not seen on the class (learn) page, which uses the top menu only.
- Evidence: shotsB3-5-course-signed-in-desktop-en.png; shotsB3-7-course-a-counts-2-desktop-en.png; shotsB3-9-course-locked-rows-desktop-en.png
- Notes: Fresh browser context each time (no stored sidebar state). Not checked at phone width or in the visitor view (the visitor page is fine: B3-2 screenshots).

### B3-12  Signed-in student cannot favourite a course: the course page shows the visitor state (no heart, "Sign in to buy")
- Severity: bug
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · role student1 (signed in) · desktop · en; also /wishlist
- Steps: 1. Sign in as student1. 2. Open /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (fresh load or from the catalogue). 3. Look for a favourite (heart) button at the top right of the course header; read the button under the price.
- Expected: A heart button to favourite the course for a signed-in student; the favourite kept after reload and shown on the wish list (plan B3 step 11).
- Actual: No heart button on the course page (the page has no favourite control in the DOM at all). The price box says "Sign in to buy". The API GET /api/v1/lms/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 as student1 answers signedIn true, so the page is not getting the signed-in state. The Wish List page (/wishlist) has only the tabs "Exams" and "Packages" and says "Tap the star on an exam to add it to your Wish List"; there is no courses tab.
- Evidence: shotsB3-11-wish-before-desktop-en.png; shotsB3-11-wish-list-page-desktop-en.png; API as student1: signedIn true, favourite false; bc.html (no login): no favourite key in the HTML
- Notes: Code: web/src/components/lms/student/course-page.tsx FavouriteToggle returns null when course.signedIn is false. Guess only (not checked in the browser): the course page loads its data without the session on a full load, the same kind of first-load 401 as B3-06. Related to B3-09 (Sign in to buy).

### B3-13  Course page shows the signed-out state to a signed-in student after a full page load (no Enrol, no favourite, "Sign in" buttons)
- Severity: bug
- Where: http://localhost:3000/courses/5eb8cae6-343e-45ce-82fb-9301fc8c9e03 (and /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308) · roles student1, student4 · desktop · en
- Steps: 1. Sign in as student4 (fresh login). 2. Type http://localhost:3000/courses/5eb8cae6-343e-45ce-82fb-9301fc8c9e03 in the address bar (full load), wait for the page. 3. Read the price/access box and look for a heart at the top right of the header. 4. Then from /courses click the QA Course B card (client navigation) and read the same box.
- Expected: The same box after a full load and after clicking in: "Enrol for free" for student4 (not enrolled) and a heart for the favourite.
- Actual: After a full load: "Sign in to watch for free" (course B) or "Sign in to buy" (course A), no Enrol button, no heart. After clicking in from /courses: "Enrol for free" appears. The API says signedIn true for both students. The same first-load pattern as B3-06 (the learn page's first request answers 401 after a full load).
- Evidence: shotsB3-14-courseB-before-desktop-en.png (full load, "Sign in to watch for free"); shotsB3-14-courseB-client-nav-desktop-en.png (after click, "Enrol for free"); shotsB3-9-direct-paid... and B3-5-course-signed-in-desktop-en.png (course A, full load)
- Notes: Explains B3-09 (Sign in to buy) and B3-12 (no favourite) as the same defect, verified on course B for student4. Code: web/src/components/lms/student/course-page.tsx FavouriteToggle returns null when course.signedIn is false. Root cause not checked; the guess is the course page's first fetch has no session after a full load. This blocks a student who opens a course by its address (for example after a bookmark or a reload).

### B3-14  Access end date differs between the course page (29 May 2027) and My courses (30 May 2027) for the same enrolment
- Severity: bug
- Where: http://localhost:3000/courses/5eb8cae6-343e-45ce-82fb-9301fc8c9e03 (course page) and /my-courses · role student4 · desktop · en
- Steps: 1. Sign in as student4; open QA Course B from /courses; click Enrol for free. 2. Read "Access until …" in the header and in the price box (course page). 3. Open /my-courses and read "Access until …" for QA Course B.
- Expected: The same access end date on both screens (one enrolment).
- Actual: Course page after enrolment: "Access until 29 May 2027" (header and price box). My courses: "Access until 30 May 2027." The API for the course as student4 was not checked for the date field.
- Evidence: shotsB3-14-after-enrol-desktop-en.png (29 May); shotsB3-14-my-courses-desktop-en.png (30 May)
- Notes: Possibly a time-zone (UTC date versus Dhaka date) difference in one of the two screens; not checked in the database. The enrolment was made on 30 Nov, so the access end is a year from then in both places.

### B3-15  A favourited course is not listed anywhere for the student (Wish List page has only Exams and Packages)
- Severity: bug
- Where: http://localhost:3000/wishlist (and /favourites, which redirects there) · role student1 · desktop · en
- Steps: 1. Sign in as student1. 2. Open /courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 from the catalogue; click the heart at the top right of the header (it says Remove from wish list after the click). 3. Reload the page (full load) and open Wish List from the sidebar.
- Expected: The course is kept on the student's wish list or favourites (plan B3 step 11).
- Actual: The favourite is saved (API favourite true after the click and after a full reload), but the Wish List page shows only the tabs "Exams" and "Packages" with "No exams in your Wish List yet. Tap the star on an exam to add it to your Wish List." There is no courses tab, so the favourite cannot be seen or removed from there. (The heart itself is not shown after a full load: see B3-13.)
- Evidence: shotsB3-11-heart-after-click-desktop-en.png; shotsB3-11-favourites-route-desktop-en.png (/favourites goes to /wishlist); API GET /api/v1/lms/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 as student1: favourite true
- Notes: Not checked whether the wish list API lists favourite courses (it is not shown on the page).

### B3-16  Made-up course address answers HTTP 200 with the "Course not found" page
- Severity: ux
- Where: http://localhost:3000/courses/00000000-0000-4000-8000-00000000abcd · role visitor · desktop · en
- Steps: 1. Open /courses/00000000-0000-4000-8000-00000000abcd (no such course). 2. Check the HTTP status of the page (bc.html).
- Expected: A readable not-found page (plan B3 step 15): met on screen.
- Actual: The page reads "Course not found. Check the link, or go back to the list of courses." but the HTTP status is 200, not 404 (the API call for the course answers 404 RESOURCE_NOT_FOUND, as it should).
- Evidence: shotsB3-15-made-up-id-desktop-en.png; bc.html status 200; network: GET http://localhost:8092/api/v1/lms/courses/00000000-0000-4000-8000-00000000abcd -> 404 RESOURCE_NOT_FOUND
- Notes: Not checked whether other not-found pages in the site behave the same way.

## Orchestrator, fixed before B4
- **B3-13, B3-06, B3-09: fixed.** Course queries left without a token before the session was restored. They now wait for it and are
  kept per viewer (`web/src/lib/api/lms/hooks.ts`, test `tests/lms/hooks-session.test.tsx`). Re-checked as student2 with full reloads.
- **B3-11: fixed.** The course page uses the wide detail frame without the side menu, as package pages do. The "Sign in to watch"
  line now shows only to visitors. Re-checked at 1366 px.
- **B3-12: not a bug** (the agent withdrew it; its cause was B3-13).
