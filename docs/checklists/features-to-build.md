# Features to build

Features the public site shows or promises that the app does not have yet. They stay on the landing page by decision (the mockups are labelled "Product preview · sample data"), so each one needs building before launch or its mention removed.

Audited against `db/schema.sql`, `lib/db.ts` and the dashboards.

## What exists today (for reference)

- Student career profile: degree, graduation year, skills, résumé upload, LinkedIn, GitHub, portfolio, bio
- Résumé score: rule-based (`lib/resume.ts`), scores skills, education, links, résumé, bio. Not AI, and labelled "Rule-based" everywhere it shows.
- Career goal, target roles and projects on the student profile
- Career Readiness Hub: overall readiness score, profile-complete percentage, six competencies (communication, technology, professionalism, teamwork, critical thinking, leadership) with the evidence behind each, a personalised action plan and the Fair-Ready badge (`lib/readiness.ts`, `components/dashboard/StudentReadiness.tsx`)
- Event sessions: workshops, mock interviews, company sessions, 1:1 recruiter slots, networking, talks. Organisers and companies publish them from the event page, students book them, full sessions have a waitlist that promotes automatically, hosts mark attendance
- Live event schedule and personal event plan (booked sessions plus saved companies by booth) at `/dashboard/student/schedule`
- Digital event passport, live engagement score and engagement leaderboard at `/dashboard/student/passport` (`lib/engagement.ts`)
- Company matching on skills and target roles, with save to plan
- Student application tracker with interview dates and outcomes (applied, interviewing, offer, accepted) at `/dashboard/student/applications`
- Saved companies, interest, booth visits and notes stored per event in the database (were localStorage)
- Manager analytics computed live from real activity (were stored rows seeded to zero)
- Interview invites: a company invites a student it met with up to five proposed times; the student picks one, which books it into their applications; either side is notified (`components/scan/InterviewInvite.tsx`, `components/dashboard/StudentApplications.tsx`)
- Live booth queues: students join from their plan or a company's page (up to 3 at once) and see their place; the company calls the next student, who is told it is their turn (`components/dashboard/QueueControl.tsx`, `components/dashboard/CompanyQueue.tsx`)
- In-app notifications for interview invites and replies, waitlist places and queue calls, behind the header bell (`/dashboard/notifications`)
- Opportunities: every open role at the event, ranked for the student, with internships marked and one-click tracking (`/dashboard/student/opportunities`)
- Alumni mentoring as a session type the college publishes and students book
- Coursera courses on the career profile: certificate links verified with Coursera (course, issuer, completion date, skills; the name on the certificate must match the student), plus courses in progress; employers and the college see the ones the student chooses (`lib/server/coursera.ts`, `components/dashboard/StudentCourses.tsx`)
- Coding profiles and certificates on the career profile: LeetCode and Codeforces verified with each site after the student proves the account is theirs; Credly badges verified with Credly, other certificates marked self-reported with their credential link; employers see the ones the student chooses (`lib/server/coding.ts`, `lib/server/credly.ts`, `components/dashboard/StudentCertificates.tsx`)
- Event time zones: session times are entered and shown in the event's zone on every device (`lib/format.ts`)
- Event history and company connections on the career profile, across every event (`components/dashboard/StudentHistory.tsx`)
- Company candidate list with filters (degree, graduation year, skill, target role, stage), bulk follow-up messages to scanned or shortlisted students, and CSV export (`components/dashboard/CompanyCandidates.tsx`)
- Student-only sign-up at `/students` (sign-in at `/students/sign-in`) for other sites to link to: same accounts and database as `/sign-up/student`, but no back link, the logo is not a link, and the sign-in page's "Create an account" returns to `/students`, so the company and college sign-ups are never offered. Students who sign out or whose session expires land on `/students/sign-in` (`app/students/`, `components/gradleap/AuthShell.tsx`, `components/gradleap/GradLeapSignIn.tsx`, `components/dashboard/DashboardShell.tsx`). Done in "Add a student-only sign-up at /students for other sites to link to". Also served at `https://students.gradleap.online`: there `/` is the student sign-up and `/sign-in` the student sign-in, every `/sign-up` address goes to `/`, and confirm and reset emails link back to that address (`STUDENT_HOST` in `lib/site.ts`, `next.config.ts`, `wrangler.jsonc`, `lib/server/auth-api.ts`). Done in "Serve the student sign-up at students.gradleap.online"
- Interview counts for colleges: interview invites sent at the event (not counting ones the company withdrew) and interviews booked, on the college dashboard and in the outcome report and its CSV (`getInterviewCounts` in `lib/server/rpc.ts`, `components/dashboard/EventManagerDashboard.tsx`, `lib/report.ts`). Done in "Count interview invites and bookings for colleges"

## Decision: employers see strengths, never assessments

Colleges are the customer and want their students hired, so nothing an employer sees should count against a student. Enforced in the API (`lib/server/rpc.ts`), not only hidden in the UI:

- Résumé score, readiness, competencies, engagement score, leaderboard and scan history are visible to the student and their college (the event's organiser) only.
- Employers see the profile the student chose to share: degree, year, skills, target roles, career goal, projects, résumé and links.
- A company sees only its own shortlist decisions and notes. A student sees only the companies that shortlisted them, never "maybe" or "not a fit", and never a company's notes.

So these are not planned for employers: filtering or sorting by readiness, résumé score, GPA or event activity. The landing page Employer CRM mockup was changed to match.
- Role checklists for before, during and after each event
- Events with separate student and employer codes, statuses and check-in
- QR codes and two-way scanning, with notes
- Company shortlists: shortlisted, priority, maybe, not a fit, with notes
- Direct messages between students and companies
- Per-student event stats: profile views, company scans, shortlists, messages received, engagement score
- Outcome report with CSV export (Placement Pro)

## Not built yet

Every feature the public site showed as not built is now built:

- [x] **Alumni accounts.** Each event has an alumni code the college sends as an invite link (`/sign-up/alumni?code=`); alumni sign up with any address that is not throwaway, join that college's events, host mentoring sessions students book (shown with their role, company and class year), keep a mentor profile, and see students as a fellow attendee does, without contact details, scores or verified achievements. Their scans record nothing (`alumni` in `db/schema.sql`, `components/dashboard/AlumniDashboard.tsx`, `components/dashboard/AlumniProfileEditor.tsx`, `lib/server/auth-api.ts`). Done in "Add alumni mentor accounts invited by their college"
- [x] **Offer tracking and placement rate.** A company records an offer on a student it met (scanned or shortlisted) from the student's page, which books it into the student's applications and tells them; the college sees offers, students with an offer and the placement rate (students with an offer out of those registered) on its dashboard, in the outcome report and its CSV (`components/scan/OfferControl.tsx`, `lib/report.ts`, `offers` in `db/schema.sql`). Done in "Track contacted and offer stages, offers and placement rate"
- [x] **Candidate stages "Contacted" and "Offer".** Stages Scanned, Shortlisted, Contacted, Interview and Offer on the company dashboard, its pipeline and the candidate filter. Contacted is set automatically when the company messages the student or sends an interview invite (`listContactedStudents` in `lib/server/rpc.ts`, `components/dashboard/CompanyCandidates.tsx`). Done in "Track contacted and offer stages, offers and placement rate"
- [x] **Event ROI score.** A score out of 10 on the outcome report, with its breakdown, and in the CSV: five parts worth 2 points each, earned in proportion to a target (students engaged 80%, employers active 100%, students shortlisted 30%, students invited to interview 15%, students with an offer 5%) and capped there (`ROI_PARTS` in `lib/report.ts`, `components/dashboard/RoiScore.tsx`). Done in "Add the Event ROI score to the outcome report"
- [x] **Year-over-year comparison.** Placement Pro: the outcome report shows this event's registrations, employers, engagement, shortlist and placement rates, interview invites, offers, average résumé score and ROI score next to another event the same college ran (by default the most recent one before it), with the change, and exports it as CSV (`components/dashboard/YearOverYear.tsx`, `compareReports` in `lib/report.ts`). Done in "Compare an event with the college's earlier events"

## Removed from the footer until they exist

These footer links pointed nowhere. They were taken out and will come back once each has a page:

Career Profiles, Events Hub, Readiness Hub, Employer CRM (as separate pages), Find Events, Mock Interviews, Job Board, Post Roles, Manage Candidates, Book Fair Booth, Campus Partnerships, Talent Pipeline, Career Centre Dashboard, Workshop Tools, Alumni Network.

Also removed: LinkedIn, Twitter and Instagram (no accounts yet), and Contact (no page yet). Privacy Policy and Terms are back as of "Add Privacy Policy and Terms pages".

## Claims to confirm

These are service promises, not features. Confirm each is true before launch or reword it.

| Claim | Where |
|---|---|
| "Setup in 48 hours" | CTA section |
| "No contract lock-in" | CTA section |
| "Dedicated onboarding" | CTA section |

## Resolved claims

- [x] **"GradLink Technologies LLC" in the footer.** The company is not registered yet, so the footer now reads "© GradLeap". Put the registered name back once it exists. Done in "Drop the unregistered company name from the footer"
- [x] **"UAE data residency" in the CTA section.** False, data is stored in Singapore. Replaced with "Free for students and employers". Done in "Add Privacy Policy and Terms pages"
