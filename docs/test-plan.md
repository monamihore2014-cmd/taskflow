# TaskFlow — Manual test plan

Prepared: 28 December 2026. This is a replacement checklist prepared for final local and production verification because the original test-plan.md is absent from the supplied project archive. It is not a record of executed tests or a substitute for the original capstone specification.

## Scope and setup

- Test Dashboard, Tasks, Upcoming and Settings.
- Test Chromium and Firefox; record exact browser versions and test date.
- Use widths of 320, 375, 768, 1024, 1440 and 1920 px where applicable.
- Verify Light, Dark and System preferences, including a system color-scheme change.
- Use disposable synthetic data and an isolated browser profile. Back up data before import, reset or storage recovery checks.
- Test the local release candidate and the verified GitHub Pages URL separately. Each origin has independent storage.
- Record actual outcomes, commit, environment, screenshots and any issue/retest in [test-results.md](test-results.md). All manual cases below start as Pending.

## Automated verification

Run from the project root in PowerShell, with the project dependencies installed and Playwright browsers available:

```powershell
npm ci
npm test
npm run lint
npm run format:check
npm run qa:html
Remove-Item Env:TASKFLOW_QA_URL -ErrorAction SilentlyContinue
npm run qa:browser
npm run qa:lighthouse
```

Record the exit code immediately after each command. Stop a watching Live Server before running browser QA. Preserve the actual Lighthouse reports, and do not overwrite the local evidence when collecting production results.

## Functional cases

| ID  | Test                                                                   | Expected behaviour                                                          | Actual status |
| --- | ---------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------- |
| M01 | Open Dashboard with empty data                                         | Clear empty states; zero task counts                                        | Pending       |
| M02 | Create a valid task from the global Add Task button                    | Task saves and appears on applicable pages                                  | Pending       |
| M03 | Edit an existing task                                                  | Updated fields persist after refresh                                        | Pending       |
| M04 | Open task details                                                      | Correct title, fields and timestamps displayed                              | Pending       |
| M05 | Cancel deletion, then confirm deletion                                 | Cancellation preserves task; confirmation removes it                        | Pending       |
| M06 | Complete and reopen a task                                             | Completion state and timestamp update consistently                          | Pending       |
| M07 | Search title and description                                           | Case-insensitive matching results and correct count                         | Pending       |
| M08 | Combine status, category and priority filters                          | Only matching tasks displayed                                               | Pending       |
| M09 | Sort by due date, priority, creation date and title in both directions | Correct ordering; undated tasks last when sorting by due date               | Pending       |
| M10 | Clear filters                                                          | Search/filters reset and saved default sort restored                        | Pending       |
| M11 | Select rows and select all visible tasks                               | Correct selection count and indeterminate state                             | Pending       |
| M12 | Complete selected tasks in bulk                                        | Selected tasks completed and counts updated                                 | Pending       |
| M13 | Delete selected tasks after confirmation                               | Only selected tasks are removed                                             | Pending       |
| M14 | Clear completed tasks after confirmation                               | Completed tasks removed; active tasks preserved                             | Pending       |
| M15 | Navigate between pages after updates                                   | Consistent persisted state across pages                                     | Pending       |
| M16 | Compare Dashboard counts and overall progress to Tasks                 | Counts and completion percentage agree                                      | Pending       |
| M17 | Complete or reopen from Dashboard task previews                        | State and relevant lists update                                             | Pending       |
| M18 | Create enough tasks to trigger View all                                | Conditional link opens corresponding filtered Tasks view                    | Pending       |
| M19 | Create representative due dates in all six Upcoming groups             | Correct grouping, counts and relative labels                                | Pending       |
| M20 | Collapse and expand Upcoming groups; refresh                           | Accordion view state is restored for the session                            | Pending       |
| M21 | Edit name and save profile                                             | Greeting and initials update and persist                                    | Pending       |
| M22 | Switch theme from global and Settings controls                         | Theme controls stay in sync; preference persists                            | Pending       |
| M23 | Change widget visibility, city and units                               | Saved settings applied on Dashboard; valid city lookup succeeds             | Pending       |
| M24 | Set default sorting                                                    | New Tasks view uses saved preference; clearing filters resets to it         | Pending       |
| M25 | Create a custom category on Dashboard and Settings                     | New category appears in forms and filters                                   | Pending       |
| M26 | Rename a custom category with associated tasks                         | Related task category names update                                          | Pending       |
| M27 | Delete a custom category with associated tasks                         | Confirmation; affected tasks reassigned to Other                            | Pending       |
| M28 | Attempt to edit/delete protected categories                            | Work, Study, Personal, Health and Other remain protected                    | Pending       |
| M29 | Export a JSON backup                                                   | File includes schema version, tasks, categories and settings                | Pending       |
| M30 | Preview and merge a valid backup                                       | Existing tasks retained, collisions reconciled according to merge rules     | Pending       |
| M31 | Preview and replace with a valid backup                                | Confirmed validated backup replaces current snapshot                        | Pending       |
| M32 | Load sample data with confirmation                                     | Sample tasks added without overwriting existing records                     | Pending       |
| M33 | Reset using required typed confirmation                                | Only TaskFlow data and auxiliary keys reset                                 | Pending       |
| M34 | Load and refresh quote widget                                          | Quote and source/author shown, or meaningful fallback                       | Pending       |
| M35 | Load and refresh weather widget                                        | City, temperature, conditions and daily range shown, or meaningful fallback | Pending       |

## Edge and recovery cases

| ID  | Test                                                                 | Expected behaviour                                                                    | Actual status |
| --- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------- |
| E01 | Submit blank or too-short title                                      | Validation feedback; no invalid task saved                                            | Pending       |
| E02 | Test maximum title and description lengths                           | Limits enforced without losing valid existing state                                   | Pending       |
| E03 | Enter a past due date and an undated task                            | Past due warning; correct overdue and undated behaviour                               | Pending       |
| E04 | Test month/year/leap-day and week boundaries                         | Calendar-based grouping and relative labels stay correct                              | Pending       |
| E05 | Use a filter producing no matches                                    | Appropriate no-matching-tasks state and accurate count                                | Pending       |
| E06 | Change filters with selected tasks                                   | Selection remains consistent with visible tasks                                       | Pending       |
| E07 | Add a duplicate category differing only by case                      | Duplicate rejected with useful feedback                                               | Pending       |
| E08 | Enter a task title containing literal `<img src=x onerror=alert(1)>` | Literal text displayed; no injected image or alert; remove synthetic task afterwards  | Pending       |
| E09 | Import invalid JSON, invalid schema or unsupported version           | Import rejected; current data unchanged                                               | Pending       |
| E10 | Import duplicate task IDs or collisions with current data            | Invalid duplicate IDs within a file rejected; merge collisions handled with fresh IDs | Pending       |
| E11 | Cancel import after preview or use incorrect reset phrase            | No destructive operation performed                                                    | Pending       |
| E12 | Use an isolated profile to simulate unavailable or corrupt storage   | Recovery guidance or error feedback; no silent overwrite                              | Pending       |
| E13 | Change saved data in a second tab and try a stale write              | Stale-write feedback; refresh required                                                | Pending       |
| E14 | Disconnect network and retry widgets                                 | Meaningful cached/fallback or error state; task operations remain usable              | Pending       |
| E15 | Use invalid weather city                                             | Verification fails; previous preferences preserved                                    | Pending       |
| E16 | Use long names, titles and narrow viewport                           | Content remains usable without unintended horizontal overflow                         | Pending       |

## Browser, accessibility and production checks

| ID  | Test                                                   | Expected behaviour                                                           | Actual status |
| --- | ------------------------------------------------------ | ---------------------------------------------------------------------------- | ------------- |
| P01 | Verify successful Pages workflow and deployed commit   | Workflow completion and URL recorded                                         | Pending       |
| P02 | Open all four direct URLs and refresh each             | Pages load with correct relative assets and navigation                       | Pending       |
| P03 | Inspect Console and Network while navigating           | No unexpected runtime errors or missing assets                               | Pending       |
| P04 | Check all listed viewport widths                       | Responsive navigation, forms, table/cards and widgets remain usable          | Pending       |
| P05 | Verify Light, Dark and System on all pages             | Readable, consistent appearance; preference persists                         | Pending       |
| P06 | Navigate using Tab, Shift+Tab, Enter, Space and Escape | Focus is visible; controls operable and logical                              | Pending       |
| P07 | Open and close task/confirmation dialogs by keyboard   | Focus managed within dialog and restored appropriately                       | Pending       |
| P08 | Review accessible labels, status messages and contrast | Meaningful names and readable controls; record observed issues               | Pending       |
| P09 | Test real production APIs and JSON export/import       | Functional or explicit fallback states; backup works with synthetic data     | Pending       |
| P10 | Run Lighthouse for each page on mobile and desktop     | Targets: Performance 85+, Accessibility 90+, Best Practices 90+, SEO 80+     | Pending       |
| P11 | Render 200+ synthetic tasks in isolated profile        | Record measured responsiveness and observed bottlenecks, not an assumed pass | Pending       |
| P12 | Verify README links, screenshot files and wireframes   | Links resolve and evidence matches actual files                              | Pending       |

For live Lighthouse, open each production page in a clean Chrome profile, open DevTools > Lighthouse, select Navigation and Mobile or Desktop, then analyze the page. Save the actual reports separately from the local audit.

## Result recording template

| Case ID | Date/time | Browser/device | Commit / URL | Actual observation | Pass / Fail / Blocked / Not run | Evidence / issue |
| ------- | --------- | -------------- | ------------ | ------------------ | ------------------------------- | ---------------- |
| [ID]    | [actual]  | [actual]       | [actual]     | [actual]           | Not run                         | [path or issue]  |

A pending case is not a pass. If an issue is fixed, record the original outcome and the retest; do not invent or retroactively alter evidence. Automated accessibility checks do not constitute formal certification. Review this plan against the original grading brief before submission.
