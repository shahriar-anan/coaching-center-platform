# Findings B9

### B9-01  With courses off, the student dashboard still shows the single Exams door instead of the MCQ and Written doors
- Severity: ux
- Where: http://localhost:3000/dashboard · role student1 · desktop · en · NEXT_PUBLIC_COURSES=0
- Steps: 1. Run the web with courses off. 2. Sign in as a student and open the dashboard.
- Expected: The dashboard as it was before courses (MCQ and Written doors).
- Actual: One Exams door that opens /exams, beside an empty half. /exams works.
- Evidence: shots/B9-1-student1-dashboard-desktop-en.png; home-page.tsx ExamDoors does not check the switch (live code had /mcq and /written doors)
- Notes: Owner decision: it matters only if a release goes out with courses off.

### B9-02  With courses off, Payment records still lists course payments and links to the course pages that answer 404
- Severity: ux
- Where: http://localhost:3000/staff/payment-records · role master · desktop · en · courses off
- Steps: 1. Run with courses off on a database that has course payments. 2. Open Payment records.
- Expected: No course entries.
- Actual: Course payment rows are listed with an Open courses link. The kind filter is hidden. Finance shows no course lines.
- Evidence: shots/B9-2-master-staff-payment-records-desktop-en.png
- Notes: Only possible after courses were used and then switched off (the rollback of plan section 16).
