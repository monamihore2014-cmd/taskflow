# TaskFlow — Release readiness checklist

Date: 27 December 2026. Release candidate preparation only; deployment and acceptance are not yet complete.

## Gate 1 — Current release candidate

- [ ] Apply the cumulative Dashboard category-management update and this release-preparation update to the Windows repository.
- [ ] Run `git status`, `git diff --check`, review the exact changes and confirm no real localStorage export, credentials, node_modules, or raw QA artifacts are staged.
- [ ] Run `npm ci`, `npm test`, `npm run lint`, `npm run format:check` and `npm run qa:html`.
- [ ] Stop Live Server, clear any old TASKFLOW_QA_URL override, install Playwright browsers and run `npm run qa:browser`. Expect 144 page checks plus 36 keyboard flows. Review violations, incomplete axe findings, navigation evidence and focus traces; passing automation is not manual accessibility certification.
- [ ] Run `npm run qa:lighthouse`. Review eight score reports against the documented targets (85/90/90/80), not merely the aggregate.
- [ ] Complete the 50 manual cases in test-plan.md and record browser versions, commit, screenshots, and actual outcomes in test-results.md. Include Dashboard category creation, rename/delete, protected defaults, task reassignment and View all navigation. Verify Light/Dark/System, small widths and keyboard/screen reader workflows.
- [ ] Resolve or document every remaining finding and rerun impacted checks. No release authorization on a blocked or failed required gate.

### Known open findings

| Finding                                                             | Current status                                                                     |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Chromium navigation interruptions (38 in last reported matrix)      | Runner mitigation implemented; fresh browser evidence required                     |
| Chromium task modal focus escape (1440 System)                      | Still open; focus trace will identify key, step, active element and document focus |
| Lighthouse 8/8 on earlier snapshot                                  | Retest current candidate                                                           |
| Manual acceptance and latest UI screenshots                         | Pending                                                                            |
| Actual remote history, capstone PDF recheck and submission sign-off | Pending                                                                            |

## Gate 2 — Requirement traceability and documentation

The existing functional-audit.md maps FR-01–61 and technical requirements against the original specification. Reconcile each row with current code, tests and manual results. Do not interpret a source/DOM test as a browser pass.

- FR-11–15 / FR-51: Dashboard and Settings share category creation, protected defaults and rename/delete; reassignment to Other and persistence are tested. Manual confirmation and keyboard evidence pending.
- FR-26–33: Dashboard current data and conditional previews; verify View all links and empty states.
- FR-34–45: Upcoming and API widget functionality; verify actual service availability and error states.
- FR-52–61: Data management and feedback; verify real browser download, chooser, confirmations and storage recovery.
- Technical requirements: use the existing audit and technical-qa.md; record Bootstrap, accessibility, responsiveness, lint, HTML, performance and browser evidence against exact specification.
- Review original capstone PDF, verify every requirement and any submission/AI assistance rules with the instructor. This checklist does not claim a new independent review of the PDF.
- Update README and architecture to match the deployed commit. Record limitations: origin-local data, API network dependency, no backend/authentication.

## Gate 3 — Commit history and merge

On the user's actual Git repository:

1. Commit verified changes on feature/core-functionality and push.
2. Fetch remote branches; review git log --oneline --graph --decorate --all and git diff main...feature/core-functionality --stat. Confirm meaningful incremental commits (the earlier audit records a minimum of 25 commits; verify against the PDF). Do not fabricate commits.
3. Open a PR to main or merge locally after all gates pass. Resolve conflicts, rerun unit/lint/format/HTML checks, then push main. Do not force-push.

## Gate 4 — GitHub Pages and production smoke

After review and merge, configure GitHub Pages to deploy the main branch / (root) from repository Settings > Pages. TaskFlow is a static application; no npm build is required for runtime. Confirm Pages deployment success, copy the actual URL into README, and verify the URL. Check all four direct page routes, relative links, favicon, JS/CSS, theme, CRUD, categories, import/export and actual weather/quote requests. Production storage is independent of localhost; use synthetic tasks and remove them afterward. Do not copy personal data into screenshots.

## Gate 5 — Submission and viva

Capture genuine final desktop/mobile screenshots for all four pages in the requested themes; attach actual evidence and verify live/demo URL, README and source archive. Prepare a short demo covering task CRUD, category management, validation, search/filter/sort, dashboard/upcoming, themes, widgets and JSON backup. Be ready to explain Task/TaskManager, AppState, DataService and StorageService, atomic writes, local calendar dates, API caching, accessibility and limitations. Verify the instructor's AI disclosure requirements. Final approval and submission remain with the user.
