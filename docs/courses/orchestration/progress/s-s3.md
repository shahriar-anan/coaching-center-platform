# S3: YouTube check and exam options (agent S, 25 Nov 2026)

## Built

- `GET /api/v1/staff/lms/youtube?url=` (`LmsLookupController`, LMS_EDIT): `LmsYoutubeService` recognises watch, youtu.be, embed, live
  and shorts links. It asks YouTube's oEmbed through `LmsYoutubeClient`: 200 gives `ok` with the title and
  `https://i.ytimg.com/vi/<id>/hqdefault.jpg`; 401/403 gives `EMBED_OFF`; 404 gives `NOT_FOUND`; anything else that is not a link gives
  `NOT_A_LINK`.
- `LmsYoutubeHttpClient`: the default client, a GET to oEmbed with a 5-second limit. A timeout, a network error or a reply that is not
  JSON counts as no answer.
- `GET /api/v1/staff/lms/exam-options?q=` (LMS_EDIT): `LmsExamOptionService` returns published exams (`scope` EXAM, with `type`,
  `liveAt`, `endAt`) and published packages (`scope` PACKAGE, with `examCount` = memberships not removed). The match is on the English
  or Bangla title, case-insensitive, with LIKE wildcards escaped. At most 100 of each kind come back (a cap I chose; not in the spec).

## Tests

Run through `lms-mvn.ps1 -Agent S` (not -Full):

- `LmsYoutubeCheckIT` 6 (fake oEmbed replaces the HTTP client through `@Primary`): every link form, not-a-link, 404, 401, the
  no-answer case, instructor 403. All pass.
- `LmsExamOptionsIT` 3: published exam and package match, the draft exam is left out, package count, wildcard title, instructor 403.
  All pass.
- `AuditLogIT` 3 (touched: the `// LMS-S` block gained the two S3 routes). All pass.

## Open questions

1. No answer from YouTube returns `ok: false` with `reason: null` (the contract type allows null). The editor should say "try again"
   for that case; W decides the text.
2. The exam-options cap of 100 per kind is my choice; say if the picker needs paging instead.
3. The YouTube check is a plain GET with no caching. Each save of a class link makes one call, as the spec says.
