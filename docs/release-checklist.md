# TaskFlow — Release readiness checklist

Updated: 28 December 2026. This checklist separates confirmed evidence from work still requiring verification. It does not authorize submission or claim that production is live.

## Gate 1 — Local release candidate

- [x] Feature branch merged into main and pushed (reported by repository owner).
- [x] Latest browser QA: 180/180 checks passed, exit code 0.
- [x] Latest Lighthouse QA: all eight page/device audits passed, exit code 0.
- [x] Local Lighthouse reports and desktop/mobile application screenshots are included in the supplied archive.
- [ ] Verify latest regression, lint, formatting and HTML validation outcomes, and record actual outputs.
- [ ] Review staged changes and confirm no personal exports, credentials, node_modules or unintended application changes are staged.
- [ ] Complete manual cases and record browser versions, commit, evidence and actual outcomes in [test results](test-results.md).

Earlier Chromium navigation and focus failures and the Dashboard mobile Lighthouse score of 83 are superseded by the latest reported successful local runs. This does not establish that every manual accessibility or production scenario passes.

## Gate 2 — Documentation and capstone traceability

- [ ] Save final README, data model, architecture, test plan, test results and release checklist.
- [ ] Verify links and evidence paths against the repository.
- [ ] Review the original capstone PDF against current implementation and document any unmet or unverified requirement.
- [ ] Confirm the instructor's AI assistance and disclosure rules; obtain any required approval before submission.
- [ ] Review the actual application screenshots for privacy and accuracy.
- [ ] Confirm latest QA results are associated with the correct tested commit, not a later documentation commit.

The old functional audit and technical QA notes are not present in the supplied archive. The replacement [manual test plan](test-plan.md) is a pending verification checklist, not a reconstruction of the original audit or proof of requirement compliance.

## Gate 3 — Git documentation release

- [ ] Confirm main is current and review the real commit history (36 commits previously reported; verify the current count).
- [ ] Review and stage documentation only with `git add -A -- README.md docs/`.
- [ ] Check staged paths and run `git diff --cached --check`.
- [ ] Commit the documentation and push main.
- [ ] Confirm clean working tree and remote branch alignment.

Never fabricate or backdate commits. Keep the required meaningful commit history.

## Gate 4 — GitHub Pages

- [x] Repository Pages settings show Deploy from a branch, main, / (root).
- [ ] Verify the latest Pages build and deployment workflow completed successfully.
- [ ] Record the actual deployed commit and confirmed URL.
- [ ] Open all four direct page URLs, refresh each and verify no unexpected console or missing-resource errors.
- [ ] Verify task operations, category protections, import/export, theme, responsive layout, keyboard navigation and actual API widgets.
- [ ] Run Lighthouse against the live site and record actual scores separately from local results.
- [ ] Replace the pending Live demo text in README with the verified URL; commit and push it.
- [ ] Recheck deployment after the final documentation push.

Expected URL: https://monamihore2014-cmd.github.io/taskflow/

Use synthetic test tasks. Production storage is independent of localhost. Back up data before testing destructive operations and remove test data afterward.

## Gate 5 — Submission and viva

- [ ] Repository link and verified live URL open for the evaluator.
- [ ] README, architecture, data model, manual test plan and recorded test results are complete.
- [ ] Eight approved wireframe images and eight application screenshots are present; verify any additional theme screenshots required by the brief.
- [ ] Lighthouse reports and screenshots are included and match recorded scores.
- [ ] Confirm the required 25+ meaningful commits against the actual Git history and capstone brief.
- [ ] Verify the original submission format, requested source archive and all required supporting evidence.
- [ ] Review and disclose any AI assistance truthfully under instructor policy.
- [ ] Prepare a demo of task CRUD, categories, validation, search/filter/sort, Dashboard, Upcoming, themes, widgets and JSON backup.
- [ ] Prepare to explain Task/TaskManager, AppState, DataService, StorageService, persistence, local calendar dates, API caching, accessibility and limitations.
- [ ] Final approval and submission by the student.

Related documents: [architecture](architecture.md), [data model](data-model.md), [test plan](test-plan.md), [test results](test-results.md) and [Lighthouse summary](lighthouse/summary.json).
