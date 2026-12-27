# TaskFlow — Manual acceptance test plan

Date: 27 December 2026. **Not yet manually executed in a real browser.** Automated regression and DOM evidence is documented separately in functional-audit.md and technical-qa.md; record final sign-off in test-results.md. Record results on your Windows project after applying the update. Use a disposable browser profile or export a backup before destructive tests; do not use production/personal data.

Environment: serve via VS Code Live Server. Record date, commit SHA, browser/version and viewport. Chrome plus Firefox or Edge. Run all tests in Chrome; repeat critical paths and responsive matrix in the second browser. The Actual and Result fields are intentionally pending; replace them only after observing the result.

| ID  | Feature                     | Steps                                                           | Expected result                                                    | Actual  | Result  | Fix notes |
| --- | --------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ | ------- | ------- | --------- |
| M01 | Empty app                   | Fresh profile, open Dashboard                                   | All counts 0; progress 0%; empty messages                          | Pending | Pending |           |
| M02 | Add task                    | Add title, category, priority, date from header                 | Modal saves one task; success toast                                | Pending | Pending |           |
| M03 | Title validation (edge)     | Submit empty, spaces, two chars and 101 chars                   | Rejected or visibly limited to 100; field error for invalid values | Pending | Pending |           |
| M04 | HTML injection (edge)       | Add title containing literal script/HTML text                   | Text displayed literally; no execution                             | Pending | Pending |           |
| M05 | Description limit (edge)    | Paste more than 500 chars                                       | Limited/rejected; visible counter                                  | Pending | Pending |           |
| M06 | Past date (edge)            | Enter yesterday and save                                        | Inline warning; overdue badge and text                             | Pending | Pending |           |
| M07 | Undated (edge)              | Create with empty due date                                      | Appears in No Due Date                                             | Pending | Pending |           |
| M08 | Today (edge)                | Create due today                                                | Due today; not overdue                                             | Pending | Pending |           |
| M09 | Duplicate title (edge)      | Save same title twice                                           | Two unique records                                                 | Pending | Pending |           |
| M10 | Edit                        | Open edit, adjust title/category                                | Prefilled controls; changes persist                                | Pending | Pending |           |
| M11 | No-change edit (edge)       | Save without editing                                            | No error; updatedAt unchanged                                      | Pending | Pending |           |
| M12 | Cancel edit (edge)          | Change title then Cancel                                        | Original remains                                                   | Pending | Pending |           |
| M13 | Details                     | Open details                                                    | Description and timestamps visible                                 | Pending | Pending |           |
| M14 | Completion (edge)           | Complete and reopen                                             | completedAt set/cleared, counts refresh                            | Pending | Pending |           |
| M15 | Delete                      | Cancel confirmation then confirm                                | Cancel retains; confirm removes and shows toast                    | Pending | Pending |           |
| M16 | Bulk selection              | Select one and select all visible                               | Count/indeterminate correct; hidden selections reconciled          | Pending | Pending |           |
| M17 | Bulk complete               | Select several active tasks and complete                        | All selected completed in one commit                               | Pending | Pending |           |
| M18 | Bulk delete/clear           | Confirm selected deletion and Clear completed                   | Only target tasks removed; confirmations                           | Pending | Pending |           |
| M19 | Search                      | Search by title and description, mixed case/spaces              | Correct matches; brief debounce                                    | Pending | Pending |           |
| M20 | Combined filters/sort       | Set status/category/priority and direction                      | AND filters; correct count/order                                   | Pending | Pending |           |
| M21 | No matches (edge)           | Search impossible term; clear                                   | Distinct no-match state; all filters reset                         | Pending | Pending |           |
| M22 | Query refresh (edge)        | Set filters/sort; refresh and navigate away/back                | Query restored in same session                                     | Pending | Pending | A01       |
| M23 | Dashboard sync              | Create due today in Tasks, navigate; quick complete             | Counts and today/recent list update                                | Pending | Pending |           |
| M24 | Upcoming groups             | Load samples; inspect six groups, collapse and reload           | Correct counts; groups remembered                                  | Pending | Pending |           |
| M25 | Upcoming actions            | Edit/complete/delete from group                                 | Groups/counts update, delete confirmed                             | Pending | Pending |           |
| M26 | Category validation (edge)  | Add custom then duplicate in different case                     | Duplicate rejected                                                 | Pending | Pending |           |
| M27 | Category rename/delete      | Rename used category, delete after confirmation                 | All tasks updated or moved to Other                                | Pending | Pending |           |
| M28 | Protected categories        | Inspect five defaults                                           | Cannot rename/delete                                               | Pending | Pending |           |
| M29 | Profile                     | Save display name, navigate Dashboard                           | Personalized greeting/initials reflect saved name                  | Pending | Pending |           |
| M30 | Appearance                  | Light, Dark, System; emulate OS theme; refresh                  | Correct modes persist and follow OS                                | Pending | Pending |           |
| M31 | Widget preferences          | Toggle weather/quote; change units/city                         | Visibility and units persist                                       | Pending | Pending |           |
| M32 | Unknown city (edge)         | Save invalid city                                               | Inline message; previous setting kept                              | Pending | Pending |           |
| M33 | APIs (edge)                 | New quote/refresh weather; simulate slow/offline/500            | Loading/fallback/cached status; other UI usable                    | Pending | Pending |           |
| M34 | Export                      | Download JSON, inspect contents                                 | Valid full tasks/categories/settings backup                        | Pending | Pending |           |
| M35 | Merge import (edge)         | Import same export and confirm Merge                            | Fresh colliding IDs, unique categories                             | Pending | Pending |           |
| M36 | Replace import              | Preview replace, cancel, then confirm                           | Cancel unchanged; confirm restores selected snapshot               | Pending | Pending |           |
| M37 | Invalid import (edge)       | TXT, empty, invalid JSON, missing field, wrong type, >5 MB      | Error; existing data unchanged                                     | Pending | Pending | A06       |
| M38 | Sample/reset                | Cancel samples, then load; reset with wrong/correct typed value | Correct confirmation; default snapshot reset                       | Pending | Pending |           |
| M39 | Scoped storage              | Add unrelated storage key; confirm reset                        | Unrelated key survives                                             | Pending | Pending |           |
| M40 | Corrupt storage (edge)      | Back up; corrupt taskflow:data; reload                          | Friendly recovery; normal writes blocked; reset/import recovery    | Pending | Pending |           |
| M41 | Quota failure (edge)        | Use test-only quota simulation or DevTools fixture              | No partial write; error and previous state                         | Pending | Pending |           |
| M42 | Stale tab (edge)            | Open two tabs, save in A, edit in B; also clear storage in A    | B warns and rejects stale save; refresh then works                 | Pending | Pending | A03       |
| M43 | Rapid actions (edge)        | Double-click Add submission or Delete confirmation              | No duplicate creation/deletion or error                            | Pending | Pending |           |
| M44 | Long title/200 tasks (edge) | Import 200 valid tasks including long unbroken title            | Responsive render; no overflow; query smooth                       | Pending | Pending |           |
| M45 | Midnight (edge)             | Change test machine date across midnight and refresh            | Greeting/date buckets recalculate                                  | Pending | Pending |           |
| M46 | Keyboard                    | Without mouse: skip link, add/edit/complete/delete; Escape      | Visible focus, focus trap and restoration; all actions reachable   | Pending | Pending |           |
| M47 | Contrast                    | Inspect text, badges, buttons and focus in both themes          | WCAG AA; no color-only information                                 | Pending | Pending |           |
| M48 | Storage/session failure     | Disable session storage in test environment                     | View still usable, preference warning, core data intact            | Pending | Pending |           |
| M49 | Default sorting             | Save new default; start fresh session or clear filters          | Saved sorting used                                                 | Pending | Pending |           |
| M50 | Error-free navigation       | All pages, normal and empty data                                | No unexpected console errors; assets load                          | Pending | Pending |           |

## Responsive and browser record

For each cell verify all four pages, default/empty and populated states, no horizontal page overflow, modal fullscreen below 576px, sticky desktop sidebar, mobile menu, readable filter labels, buttons and 44px touch targets. Mark only after testing.

| Width | Chrome light/dark | Firefox or Edge light/dark |
| ----- | ----------------- | -------------------------- |
| 320   | Pending           | Pending                    |
| 375   | Pending           | Pending                    |
| 768   | Pending           | Pending                    |
| 1024  | Pending           | Pending                    |
| 1440  | Pending           | Pending                    |
| 1920  | Pending           | Pending                    |

## Lighthouse

Run each page under the same controlled conditions (and note the selected Lighthouse mode). Save actual screenshots under docs/lighthouse.

| Page      | Performance >=85 | Accessibility >=90 | Best Practices >=90 | SEO >=80 | Screenshot |
| --------- | ---------------- | ------------------ | ------------------- | -------- | ---------- |
| Dashboard | Pending          | Pending            | Pending             | Pending  | Pending    |
| Tasks     | Pending          | Pending            | Pending             | Pending  | Pending    |
| Upcoming  | Pending          | Pending            | Pending             | Pending  | Pending    |
| Settings  | Pending          | Pending            | Pending             | Pending  | Pending    |

## Other release checks

- W3C HTML validator on all four pages.
- Git accessible to instructor, at least 25 meaningful commits; final source matches deployed URL.
- README includes actual screenshots, live URL, instructions, architecture, limitations and credits.
- Student verifies academic integrity requirements and can explain implementation and tests.
