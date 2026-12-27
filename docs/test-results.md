# TaskFlow — Technical QA and manual acceptance results

Snapshot date: 27 December 2026. This is a real automated-results record plus an **unfinished manual acceptance record**. Fill all pending entries with observed evidence on the Windows project. Do not substitute planned expectations for actual results.

## Recorded evidence

| Check                                         | Actual                                                                           | Status                  |
| --------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------- |
| Node domain, service, UI and regression tests | 341 passed, 0 failed, 0 skipped                                                  | Pass                    |
| ESLint                                        | 0 errors, 0 warnings                                                             | Pass                    |
| Prettier                                      | All matched files use configured code style                                      | Pass                    |
| Static HTML validation                        | All 4 files pass html-validate                                                   | Pass                    |
| Bootstrap dropdown and toast DOM smoke test   | Real Bootstrap JS, jsdom; display, selection, Escape focus return, toast dismiss | Pass (DOM only)         |
| Contrast token pairs                          | Light minimum text 5.13, badges 5.49, controls/focus 3.34; dark 7.70, 7.93, 4.64 | Pass (token pairs only) |
| 220 Task list regression                      | All rows rendered, row reuse, query to one result                                | Pass (DOM only)         |
| Real Chromium and Firefox                     | Missing executable; download blocked                                             | Blocked                 |
| Lighthouse                                    | Chrome debugging port could not be obtained                                      | Blocked                 |
| Manual acceptance                             | 50 planned cases in test-plan.md, none executed manually here                    | Pending                 |

## Required real browser matrix

Repeat on each of the four pages, each theme (Light, Dark and Follow system; change OS preference in system mode), each viewport, and both browsers. Record browser version, OS, actual outcome and screenshot/evidence reference. Mark failures, not just passes. Browser runner is a starting point; inspect results and visually verify.

| Viewport | Chrome  | Firefox/Edge | Evidence / notes |
| -------: | ------- | ------------ | ---------------- |
|    320px | Pending | Pending      |                  |
|    375px | Pending | Pending      |                  |
|    768px | Pending | Pending      |                  |
|   1024px | Pending | Pending      |                  |
|   1440px | Pending | Pending      |                  |
|   1920px | Pending | Pending      |                  |

## Keyboard and accessibility checks

| Check                                     | Expected                                                                                              | Actual  | Status  |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------- | ------- |
| Skip link                                 | Visible when focused; goes to main                                                                    | Pending | Pending |
| Navigation                                | All routes selectable; one active item; sticky desktop sidebar                                        | Pending | Pending |
| Mobile menu and Appearance                | Keyboard opening/closing, radio arrow keys, Escape, correct focus order                               | Pending | Pending |
| Add, edit, details and delete modal       | Focus enters appropriate control; Tab/Shift+Tab contained; Escape closes; focus returns appropriately | Pending | Pending |
| Category, import, sample and reset modals | Correct initial focus, focus trap/return, errors announced                                            | Pending | Pending |
| Toast close and action                    | Accessible label, status/error announcement, sensible focus return                                    | Pending | Pending |
| Form errors                               | Labels associated, text messages clear, focus first invalid control                                   | Pending | Pending |
| Real computed contrast/axe                | Review Light/Dark/System and all report violations/incomplete checks                                  | Pending | Pending |
| 44px targets & zoom                       | Touch controls usable at 320/375px; 200% zoom no clipped content                                      | Pending | Pending |
| Screen reader                             | Table/card labels, groups, progress and live regions intelligible                                     | Pending | Pending |
| 220 tasks                                 | Measure real render, filter latency, sticky layout, scroll, long title                                | Pending | Pending |

## Lighthouse evidence

Targets: Performance >= 85; Accessibility >= 90; Best Practices >= 90; SEO >= 80. Record actual numeric scores, not estimated values.

| Page      | Mode    | Performance | Accessibility | Best Practices | SEO | Result  |
| --------- | ------- | ----------: | ------------: | -------------: | --: | ------- |
| Dashboard | Mobile  |           — |             — |              — |   — | Blocked |
| Dashboard | Desktop |           — |             — |              — |   — | Blocked |
| Tasks     | Mobile  |           — |             — |              — |   — | Blocked |
| Tasks     | Desktop |           — |             — |              — |   — | Blocked |
| Upcoming  | Mobile  |           — |             — |              — |   — | Blocked |
| Upcoming  | Desktop |           — |             — |              — |   — | Blocked |
| Settings  | Mobile  |           — |             — |              — |   — | Blocked |
| Settings  | Desktop |           — |             — |              — |   — | Blocked |

## Final manual test sign-off

- Tester: Monami Hore
- Tested commit SHA: Pending
- Date and environment: Pending
- Chrome version: Pending
- Second browser/version: Pending
- 50 functional cases: fill actual and status columns in [test-plan.md](test-plan.md).
- Critical failures and fixes: Pending
- Retest outcome: Pending
- Deployment URL and deployed regression: Pending
- Release decision: Pending — browser and manual checks not completed.

See [technical-qa.md](technical-qa.md) for implementation decisions and reproducible verification steps.

## Windows QA evidence — first run, before release fixes (27 December 2026)

The uploaded TaskFlow QA ZIP establishes 72/144 page checks passed, 72 failed. All 36 keyboard flows failed with "Modal focus escaped"; total 72/180 passed. All page structural assertions passed; every desktop page violation was label-content-name-mismatch on the Profile link. One Chromium 1024px System Settings case also reported color-contrast on the four Data Management buttons. The incomplete color-contrast checks still require manual review.

Lighthouse results before release fixes:

| Page      | Mode    | Performance | Accessibility | Best Practices | SEO | Result |
| --------- | ------- | ----------: | ------------: | -------------: | --: | ------ |
| Dashboard | Mobile  |          78 |           100 |            100 | 100 | Fail   |
| Dashboard | Desktop |          85 |           100 |            100 | 100 | Pass   |
| Tasks     | Mobile  |          92 |           100 |            100 | 100 | Pass   |
| Tasks     | Desktop |          89 |           100 |            100 | 100 | Pass   |
| Upcoming  | Mobile  |          84 |           100 |            100 | 100 | Fail   |
| Upcoming  | Desktop |          93 |           100 |            100 | 100 | Pass   |
| Settings  | Mobile  |          97 |           100 |            100 | 100 | Pass   |
| Settings  | Desktop |          89 |           100 |            100 | 100 | Pass   |

See [release-qa-fixes.md](release-qa-fixes.md) for corrections. The above is historical evidence, not a post-correction PASS. The real browser matrix, keyboard tests, Lighthouse and manual acceptance need to be rerun on the updated project before release.

## Windows QA evidence — subsequent reported runs (27 December 2026)

The user-reported Lighthouse rerun passed all eight configured targets before the latest Dashboard category/layout changes. These are historical scores, not a fresh run of the release candidate.

| Page      | Mode    | Performance | Accessibility | Best Practices | SEO | Result |
| --------- | ------- | ----------: | ------------: | -------------: | --: | ------ |
| Dashboard | Mobile  |          99 |            96 |             96 | 100 | Pass   |
| Dashboard | Desktop |          86 |            96 |             96 | 100 | Pass   |
| Tasks     | Mobile  |          90 |            96 |             96 | 100 | Pass   |
| Tasks     | Desktop |          94 |            96 |             96 | 100 | Pass   |
| Upcoming  | Mobile  |          99 |            96 |             96 | 100 | Pass   |
| Upcoming  | Desktop |          93 |            96 |             96 | 100 | Pass   |
| Settings  | Mobile  |          99 |            96 |             96 | 100 | Pass   |
| Settings  | Desktop |          89 |            96 |             96 | 100 | Pass   |

Latest reported Playwright matrix: 141/180 pass; 39 fail. Firefox passed all 90; Chromium passed 51/90. Of the 39 failures, 38 were interrupted navigation / destroyed execution-context errors and one was modal focus escape at 1440px System. The navigation log pattern suggests reload interference; it does not prove the cause. QA now uses a dedicated non-watching server, separate pages, navigation tracking and per-step keyboard focus diagnostics. The full 180 checks and Lighthouse must be rerun. The modal-focus finding remains open until reproduced or verified on the updated runner. Dashboard category creation, protection, rename and delete have since been added and covered with DOM tests.

The 341-test result applies to the local working snapshot, not a verified remote commit. Do not mark release approved until current Windows evidence and manual acceptance are recorded.

## Release candidate performance follow-up (27 Dec 2026)

User-supplied evidence from the dedicated QA server, before this patch:

- Browser matrix: **180/180 passed** (Chromium and Firefox, six viewport widths, three appearance modes, four pages and keyboard flows).
- Lighthouse: **7/8 passed**. Dashboard mobile performance 83 (target 85); Dashboard desktop 85; Tasks mobile/desktop 93/94; Upcoming 93/93; Settings 92/93. Accessibility, Best Practices and SEO: 100 for all eight runs.
- Dashboard mobile: FCP/LCP 3.475 s; TBT 102 ms; CLS 0. Render-blocking insight estimated potential savings of 1.72 s across the listed stylesheets (not a measured improvement).
- Dashboard desktop: FCP/LCP 0.621 s; CLS 0.285. The main content region accounted for almost all of the reported shift, consistent with a desktop sidebar inserted after the initial paint.

Release correction: local Bootstrap Icons subset (including navigation, category management and all weather states); stable initial sidebar geometry; no Lighthouse gate changes. See [release-performance.md](release-performance.md).

The above Lighthouse and browser results predate the correction. New browser and Lighthouse results must be recorded after applying the patch; no post-fix performance score is claimed.
