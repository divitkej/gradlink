# Landing page checklist

Scope: `/` (`app/page.tsx`) and the shared marketing chrome it uses (`components/site/`).

Update this file in the same commit as the fix. Tick the box, set the status, and note the commit.

## Status key

| Status | Meaning |
|---|---|
| Broken | Fails or gives the wrong result as written |
| Dead button | Visible control that does nothing |
| Fake content | Invented numbers, names or features presented as real |
| Partial | Works but misses part of what the UI promises |
| Verify live | Code looks right, must be confirmed on the deployed site |
| Works, test once | Wired end to end, run the test once before launch |
| Done | Fixed or removed, commit noted |
| Tracked | Kept on the page by decision, listed in another checklist |

"Automated check" below means a Playwright run against a production build (`next build` + `next start`) at 1440px and 375px.

## Progress: 17 / 21 done, 1 tracked, 2 need a real device or the live site, 1 needs the owner

## Phase 2: Navigation fixes

- [x] **Navbar logo and section links fail on /pricing.** Links now use `/#section` and the logo goes to `/`. Automated check: every link from `/pricing` lands on the right home-page section.
  `components/site/Navbar.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [x] **Colleges and Analytics go to the same section.** "Analytics" removed; tabs now follow page order: How it works, Platform, Students, Live events, Colleges, Employers, Pricing. Each goes to a different place.
  `components/site/Navbar.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"

## Phase 3: Content honesty and dead links

- [x] **Social links go nowhere.** Removed until the accounts exist.
  `components/site/Footer.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [x] **20 footer column links go nowhere.** Footer rebuilt with 11 links, all to real pages or sections (automated check: pages return 200, section ids exist). Links for unbuilt pages are listed in `features-to-build.md`. Contact removed until it has a page. Privacy and Terms are back in the footer bottom bar, done in "Add Privacy Policy and Terms pages" (see `launch.md`).
  `components/site/Footer.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [x] **Invented results in the outcome funnel.** Funnel, stats and "What a college sees after one fair" are labelled "Product preview · sample data"; "Career Fair 2025" and dates replaced with "Sample event".
  `components/landing/AnalyticsSection.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [x] **Real brand names used as customers.** Careem, PwC UAE, G42, ADNOC, Mubadala and Abu Dhabi University replaced with generic names (Fintech firm, Consulting firm, AI startup, Energy company, Investment firm, Sample University) across the landing page, sign-up form placeholders and company profile editor.
  `components/landing/*`, `components/gradleap/SignUpForm.tsx`, `components/dashboard/CompanyProfileEditor.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [x] **Mockups show unlabelled sample data.** Every mock screen carries a "Product preview · sample data" label (`components/landing/SampleDataLabel.tsx`). Invented hero stats (12+ colleges, 18K+ students, 200+ employers) removed.
  `HeroDashboard.tsx`, `ProductReveal.tsx`, `ReadinessSection.tsx`, `LiveEventSection.tsx`, `SpatialShowcaseSection.tsx`, `EmployerCRMSection.tsx`, `AnalyticsSection.tsx`, `HeroSection.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [x] **Employer CRM mockup buttons do nothing.** The candidate action buttons and "Export CSV" were decorative. Actions are now one line of text under the list, and "Export CSV" is replaced by a "Product preview · sample data" label on the list itself (on phones the pipeline card's label is a screen away). Done in "Stop the Employer CRM mockup looking clickable"
  The filter chips now work on the preview: each opens its options, filters the 7 sample students, shows "Showing N of 7" and has Clear filters and an empty state. Chips are square, not pill-shaped. Automated check at 390px and 1440px: every option of all 8 filters returns the right students, combined filters narrow correctly, no horizontal scroll. The real company dashboard does not have these filters yet (see `features-to-build.md`).
  `components/landing/EmployerCRMSection.tsx` · Done in "Make the Employer CRM preview filters work on sample students"
- [ ] **Promises features that are not built.** Kept on the page by decision. Every unbuilt feature, and where it appears, is listed in `docs/checklists/features-to-build.md`.
  `components/landing/*` · Tracked
- [x] **Some launch claims over-promised.** Found in the go-live audit on 2026-12-05. The CTA chips now read "Start free, upgrade for reports", "Works in the phone browser, no app", "Email help from the GradLeap team" and "Free for students and employers" (replacing "Setup in 48 hours", "No contract lock-in", which the Terms contradict, and "Dedicated onboarding"). "Priority support" is now "Email support from the GradLeap team". "Live scan monitor" is kept and made true: the college dashboard's scan monitor now refreshes every 15 seconds while the tab is open (browser check: a new scan appeared within 17 seconds without a reload). "Real-time" became "live" and "on its dashboard", "A verified career identity" became "One career profile for every student, tied to their college email", "Avg response 1.8 days" became "Interviews booked 19" (a number the product counts), and the leaderboard and recent-scans cards carry the sample-data label instead of a pulsing "Live" badge. If you commit to approving colleges within 48 hours or onboarding each one personally, those chips can come back.
  `components/landing/CTASection.tsx`, `lib/billing.ts`, `components/landing/AnalyticsSection.tsx`, `SpatialShowcaseSection.tsx`, `LiveEventSection.tsx`, `components/dashboard/EventManagerDashboard.tsx` · Done in "Correct launch claims, refresh the scan monitor, limit event code guessing, fix 320px layouts"

## Phase 4: SEO

- [x] **Canonical URLs and /favicon.ico.** Public pages had no canonical link, and `/favicon.ico` (which browsers and crawlers ask for on their own) answered 404. Home, pricing, students, privacy, terms and every sign-in and sign-up page now set `alternates.canonical`, and `/favicon.ico` redirects to `/icon.svg`.
  `app/**/page.tsx`, `next.config.ts` · Done in "Open only GradLeap codes in the scanner, add canonical URLs and tests, square off pill labels"

- [x] **Add robots.txt and sitemap.** `app/robots.ts` (blocks dashboards, API, scan, events, reset) and `app/sitemap.ts` (9 public pages, Privacy and Terms added in "Add Privacy Policy and Terms pages"). Both use `NEXT_PUBLIC_SITE_URL`, so set it to the real domain at build time.
  `app/robots.ts`, `app/sitemap.ts`, `lib/site.ts` · Done in "Fix landing links, sample-data labels and SEO basics"

## Test pass

- [x] **Smooth scroll lands anchor links correctly.** Automated check with Lenis active: all 6 section links land with the section at the top, from `/` and from `/pricing`, desktop and mobile.
  `components/anim/SmoothScroll.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [ ] **Opening hero on a low-end phone.** Network background (student dots and employer rings that drift and link up, with a light now and then travelling along a link; it fades in once the word is solid and keeps moving) plus the interactive particle wordmark (particles fade in out of nothing and fly in through depth to form GradLeap, the word turns solid, hover breaks a patch into particles, drag clears only the particles under the finger while the rest of the word stays; a finger on the word drags on phones). The network pauses when scrolled past or the tab is hidden, draws at 1.5x at most on phones, keeps to about 35 nodes there, and shows one still frame with reduced motion. The particle loop sleeps once the word is solid and still, pauses off screen, and draws at 1.5x at most on phones. The test machine has no GPU (software rendering), so its frame rate is not meaningful: still check on a real low-end Android for frame rate, heat, and that the page still scrolls when the swipe starts off the word.
  `components/landing/OpeningHero.tsx`, `components/landing/ParticleWordmark.tsx`, `components/landing/wordmarkParticles.ts`, `components/landing/NetworkBackground.tsx`, `components/landing/networkField.ts` · Verify on device
- [ ] **Link preview card.** Share image regenerated with the graduation-cap logo (`app/opengraph-image.png`, source `docs/brand/opengraph-image.tsx`, in "Replace the G logo with a graduation cap"); `og:image` and `twitter:image` tags present. Deployed with `NEXT_PUBLIC_SITE_URL=https://gradlink.divitkej.workers.dev`: `og:url`, `og:image` and `twitter:image` point at the live site and the image returns 200. Still paste the URL into LinkedIn and WhatsApp, and again after the custom domain goes live.
  `app/opengraph-image.png` · Verify live
- [x] **Scroll progress bar and thread.** Removed with all other scroll-triggered animations ahead of the redesign, so there is nothing left to test.
  Done in `1317868`
- [x] **In-view animations finish and stay out of the way.** Sections play once as they enter the screen: headings and cards fade up, bars fill, readiness rings draw, the journey line draws across, the activity chart grows, the statement band rises word by word. No scroll-scrubbed, parallax or cursor effects (the opening wordmark reacting to the pointer is the one exception), and no count-up numbers. Automated check at 1440px, 375px and 390px with reduced motion: all 23 bars reach their value, rings and chart finish, nothing is left transparent, no horizontal scroll, nav links land on their sections, CRM filters still work. Bars now start from their full-width track, which fixed bars staying empty on phones.
  `components/anim/primitives.tsx`, `components/landing/*` · Done in "Animate landing sections as they scroll into view"
- [x] **Navbar links on the home page.** Automated check: all 7 tabs, Login and Get Started go to the right place. The logo scrolls back to the top when you are already on `/` (fixed in "Fix code review findings on the landing branch").
  `components/site/Navbar.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [x] **Mobile menu at 375px.** Automated check: opens, closes with X, tapping a link closes it and lands on the section, no horizontal scroll anywhere on the page (fixed a 56px overflow from the sample-data labels).
  `components/site/Navbar.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"
- [x] **Hero and CTA buttons.** Automated check: Get Started goes to `/sign-up`, Explore Platform goes to `#platform` (renamed from `#product` in "Rename the landing page product anchor to platform"). Section links scroll to their section and leave the address as `/` instead of adding `#section`, in "Scroll to home page sections without a hash in the address".
  `components/landing/HeroSection.tsx`, `CTASection.tsx` · Done in "Fix landing links, sample-data labels and SEO basics"

- [x] **Employer CRM mockup promised scores to employers.** Filters for GPA, readiness score, résumé score and event activity, and a readiness and résumé score on each candidate, contradicted the decision that employers see strengths only. Now shows degree, year, skills, target role and stage filters, and each candidate's target role and skills.
  `components/landing/EmployerCRMSection.tsx` · Done in "Keep student assessments away from employers"

## Outside this checklist

- Em dashes in signed-in dashboards, scan views and event forms were removed; see `dashboard.md`. Student dashboard work is tracked in `student-dashboard.md`.
