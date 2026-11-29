# Findings B8

### B8-01  Catalogue intro line says courses "open" when they are bought or paid in instalments
- Severity: ux
- Where: http://localhost:3000/courses · role visitor · phone and desktop · bn
- Steps: 1. Open /courses with the language set to bn (visitor, not signed in). 2. Read the line under the page title (the sentence that starts with "ক্লাস, পরীক্ষা ও নোট একসাথে").
- Expected: A natural Bangla sentence saying the rest of the courses can be bought or taken in instalments.
- Actual: The line reads "কিছু ক্লাস বিনামূল্যে, বাকিগুলো কিনে বা কিস্তিতে খোলা যায়।". "খোলা যায়" (can be opened) is used for buying, a word-for-word reading of "unlocked", so it sounds unnatural.
- Evidence: shotsB8-1-catalogue-phone-bn.png; shotsB8-1-catalogue-desktop-bn.png
- Notes: Suggested wording (for a native reader to confirm): "কিছু ক্লাস বিনামূল্যে; বাকিগুলো কিনে নিন বা কিস্তিতে নিন।"

### B8-02  English "PDF" next to the Bangla format name on the material row
- Severity: ux
- Where: http://localhost:3000/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 · role visitor · phone and desktop · bn (item list, QA নোট row)
- Steps: 1. Open QA Course A as a visitor with the language set to bn. 2. Open the first chapter (QA অধ্যায় ১) and read the QA নোট row.
- Expected: Bangla only in the format label, as the catalogue card does ("১টি পিডিএফ").
- Actual: The row reads "পিডিএফ · PDF": the format is written twice, once in Bangla and once in English.
- Evidence: shotsB8-2-course-page-desktop-bn.png; shotsB8-2-course-page-part2-phone-bn.png
- Notes: Same text on phone and desktop. Also the course page item type shows "পিডিএফ" only on other rows.

### B8-03  English "Written" (and "MCQ") on Bangla pages: exam type cards, empty-state buttons and catalogue labels
- Severity: ux
- Where: http://localhost:3000/exams and http://localhost:3000/account/payments · role student6 · phone and desktop · bn
- Steps: 1. Sign in as student6 with the language set to bn. 2. Open /exams and read the second card (title and subtitle). 3. Open /account/payments (the payment history with no exam or package payments) and read the two buttons under the empty message.
- Expected: Bangla for the exam type name, as the rest of the page uses (the subtitle reads লিখিত পরীক্ষা and the course item labels use লিখিত).
- Actual: The card title reads "Written" (subtitle "লিখিত পরীক্ষা"). The empty-state buttons on /account/payments read "MCQ" and "Written". The Bangla catalogue file also has "Written" inside Bangla strings, such as "Written পরীক্ষা" and "{n}টি Written" (web/src/i18n/messages/bn/catalog.ts), so the same words appear on the MCQ and Written pages and package lists (not opened in this stage).
- Evidence: shotsB8-9-exams-phone-bn.png; shotsB8-9-exams-desktop-bn.png; shotsB8-11-account-payments-phone-bn.png; shotsB8-11-account-payments-desktop-bn.png
- Notes: "MCQ" is a common term and is probably fine; "Written" is the one to translate (suggest "লিখিত" to match the courses screens). Found on the exams and payments pages only; the catalogue strings are a code-level observation.

### B8-04  Desktop record-payment dialog: the calendar button sticks out past the dialog edge
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/6cbcf75a-be3a-434d-bb3c-ea151bfa875d · role master · desktop · bn (dialog 'অফিসে পেমেন্ট নিন')
- Steps: 1. Sign in as master (Master Admin) with the language set to bn. 2. Open QA Course A > শিক্ষার্থী > তানভীর হাসান (the locked student4 enrolment). 3. Click 'অফিসে পেমেন্ট নিন' (do not fill in or press 'নিন').
- Expected: The dialog contains its date field and calendar button inside its border, as on the phone width.
- Actual: The date row (তারিখ, 30/11/2026) runs past the right edge of the dialog: the calendar button ('ক্যালেন্ডার থেকে বেছে নিন') ends at x 915 while the dialog ends at x 907, and the dialog scrolls sideways by 8 px (scrollWidth 456, clientWidth 448).
- Evidence: shots\B8-17.3-desktop-record-payment-desktop-bn.png; shots\B8-17.3-record-payment-check-desktop-bn.png
- Notes: The button still works; it is only clipped at the edge. Probably the date control's width in a two-column grid. Not checked after a fix.

### B8-05  "বাতিল করুন" is the label of two different actions on the enrolment page
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/9453c3e5-c500-46d6-a101-a2d730d4ac85 · role master · phone and desktop · bn
- Steps: 1. Sign in as master with the language set to bn. 2. Open QA Course A > শিক্ষার্থী > করিম উদ্দিন (student3). 3. Read the button in the header (next to 'মেয়াদ বাড়ান') and the button on the payment row CR-2026-000005.
- Expected: Two different labels: one for cancelling the enrolment (dialog 'ভর্তি বাতিল করবেন?') and one for voiding a receipt (dialog 'রসিদ CR-2026-000005 বাতিল করবেন?').
- Actual: Both buttons read "বাতিল করুন". The header button ends the student's course access; the row button cancels one receipt from the accounts. A staff member can open the wrong dialog by mistake.
- Evidence: shots\B8-17.2-enrolment-page-desktop-bn.png; shots\B8-17.6-desktop-void-desktop-bn.png; shots\B8-17.1-enrolment-page-phone-bn.png
- Notes: The dialogs have different titles, so the mistake is recoverable. Suggested: 'ভর্তি বাতিল করুন' for the enrolment and 'রসিদ বাতিল করুন' for the receipt (for a native reader to confirm).

### B8-06  Payment method "নগদ" means cash in the office dialog but Nagad on the account pages
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308/students/6cbcf75a-be3a-434d-bb3c-ea151bfa875d · role master · desktop and phone · bn (dialog 'অফিসে পেমেন্ট নিন', method list)
- Steps: 1. Sign in as master with the language set to bn. 2. Open QA Course A > শিক্ষার্থী > তানভীর হাসান and click 'অফিসে পেমেন্ট নিন'. 3. Open the method list (মাধ্যম).
- Expected: Each method has its own name: cash and the Nagad app are not both called নগদ.
- Actual: The list reads: নগদ / বিকাশ / নগদ (নগদ অ্যাপ) / রকেট / ব্যাংক. 'নগদ' is the cash option (CASH), while the Nagad wallet is 'নগদ (নগদ অ্যাপ)'. On the account pages the same method codes read CASH = 'ক্যাশ' and NAGAD = 'নগদ' (web/src/i18n/messages/bn/account.ts and courses.ts), so the word means different things on different pages.
- Evidence: shots\B8-17.3-phone-record-payment-phone-bn.png; shots\B8-17.3-record-payment-check-desktop-bn.png
- Notes: Probable fix: name the cash option for example 'ক্যাশ (হাতে)' and keep the wallet as 'নগদ' everywhere. The account-page part is from the code, not seen in this stage.

### B8-07  Teacher switches on the editor's people tab have no visible names
- Severity: bug
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (tab 'শিক্ষক ও রুটিন') · role master · phone and desktop · bn
- Steps: 1. Sign in as master with the language set to bn. 2. Open QA Course A and click the tab 'শিক্ষক ও রুটিন'. 3. Read the section 'শিক্ষকগণ' with the heading 'শিক্ষকদের তালিকা' on the right.
- Expected: Each teacher switch shows the teacher's name next to it (QA শিক্ষক এক, QA শিক্ষক দুই), so staff know which teacher they turn on.
- Actual: There are two blue switches, both on, and no names anywhere in the section. The names exist only in the switches' hidden labels (aria-label "QA শিক্ষক এক · অ্যাকাউন্ট যুক্ত: চালু" and "QA শিক্ষক দুই: চালু"). The text on screen says only 'এখানে বেছে নেওয়া শিক্ষকেরা কোর্সের পাতায় দেখাবেন।'
- Evidence: shots\B8-14.4-editor-people-desktop-bn.png; shots\B8-14.4-editor-people-phone-bn.png; shots\B8-14.4-people-switches-check-desktop-bn.png; DOM check: no text 'QA শিক্ষক এক' or 'QA শিক্ষক দুই' on the tab
- Notes: Found by reading the page's accessibility labels (tools\b8-09c.mjs). The instructors list (সম্পাদনা) shows the names, so the names are known to the page. Not checked for a course with a different set of teachers.

### B8-08  Each rich-text editor on the details tab shows its label twice
- Severity: ux
- Where: http://localhost:3000/staff/courses/f40ed0a0-b749-4d0c-a570-1dca7433e308 (tab 'বিবরণ', section 'বিস্তারিত') · role master · phone and desktop · bn
- Steps: 1. Sign in as master with the language set to bn. 2. Open QA Course A (the details tab opens first). 3. Scroll to the section 'বিস্তারিত (ইংরেজি)' and 'বিস্তারিত (বাংলা)'.
- Expected: One label above each editor box.
- Actual: The label 'বিস্তারিত (ইংরেজি)' appears twice, one above the other, and 'বিস্তারিত (বাংলা)' appears twice the same way (phone and desktop). The page text holds each label twice.
- Evidence: shots\B8-14.1-editor-details-phone-bn.png; shots\B8-14.1-editor-details-desktop-bn.png
- Notes: A DOM count on the desktop details tab gave 2 for each label. The same label component may be used on other rich-text fields (not checked in this stage).
