# UI overhaul: follow-ups noted, not built

Noted 12 Dec 2026 at Shahriar's request. Nothing here is implemented yet.

## 1. Top navbar links (Shahriar, 12 Dec)

The top navbar should have these links, in this order:

**Exams, Courses, Exam, Packages, Materials, Notices, Blog**

Points to settle before building (do not guess):
- "Exams" and "Exam" are both in the list. Probably one is meant to be something else (for example Admission, which the menu has today), or they are two different entries. Ask Shahriar which.
- **Materials** has no page today (the old menu had Publications, Media and Resources as coming-soon pages, now hidden). It needs a page or a decision on where it points.
- **Blog** is one of the four coming-soon pages hidden under D2. Showing it again means its placeholder page goes live in the navbar.
- Today's menu is: Admission, Exams (MCQ and Written), Packages, Courses, Notices. The Exams and Courses entries open the new panels (D5b). Where the panels go in the new list is part of the question.
- The list applies to the header link row (`WideNav`) and, to stay consistent, the phone drawer (`SiteMenu`) and the footer. The files are `web/src/components/shell/site-menu.tsx` (`useSiteNav`), `student-shell.tsx` (`WideNav`) and `nav-panels.tsx`.
- New text in en and bn goes in `landing.ts`; Bangla must be natural.
