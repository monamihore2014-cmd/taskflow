# TaskFlow release QA corrections

## Evidence and scope

Source: Windows TaskFlow-QA-Results.zip, 27 December 2026 (four JSON reports).
No protected or real task records were used in the automated fixture.

- 144 page checks: 72 passed, 72 failed. Every structural assertion passed, including sticky sidebar, navigation, 220-task rendering, search and System theme changes. Exactly 72 occurrences of axe label-content-name-mismatch targeted the desktop Profile link.
- 36 keyboard flows: all failed with Modal focus escaped. The original console omitted keyboard rows.
- One additional color-contrast violation in Chromium 1024 System Settings on export, import, sample and reset buttons. The report does not include computed colors. Bootstrap color interpolation during a System change is a plausible contributor; remove button transitions and verify actual rendered contrast again.
- Lighthouse Dashboard Mobile 78 performance, LCP 5.2s on the quote blockquote, estimated render-blocking savings 1,260ms. Upcoming Mobile 84 performance, CLS 0.2831 on the app frame, estimated render-blocking savings 970ms. Other six runs passed, and all reported accessibility, best practices and SEO scores were 100. These scores are historical, not proof of WCAG compliance.

## Corrections

1. Profile accessible name includes the actual visible initials followed by "Profile settings" and updates on save/import/reset. Mobile navigation labels and desktop sticky layout remain unchanged.
2. Shared Bootstrap modal explicitly wraps Tab/Shift+Tab at the first and last enabled visible controls. Bootstrap still manages focusin, Escape and modal lifecycle. Added DOM regression for both directions, disabled submit, initial focus and trigger restoration.
3. Remove animated button color changes to avoid transient contrast during a theme switch; do not suppress axe findings or lower thresholds.
4. Reserve initial header and mobile Add Task space, plus Upcoming date and open-group loading text; do not render a false zero-task count before data loads.
5. Vendor unchanged Bootstrap 5.3.3 minified CSS and bundle, source maps and MIT license, and defer the local bundle in all four pages. The existing icon CDN is retained. Local Live Server may serve assets uncompressed; actual performance must be measured. On deployment ensure static files are served with compression where supported.
6. Render the existing built-in quote with clear loading attribution until the real API response arrives. Preserve remote refresh, error, cache and attribution behavior. This intends to reduce late empty-to-quote layout changes; it does not guarantee a new LCP score because network data may still arrive late.
7. Browser QA now logs failed check names, axe targets and errors, every keyboard flow and totals. Reverse Tab is included. Lighthouse prints all numeric category scores. Neither pass criteria nor audit scope was reduced.

## Verified in this workspace

- Node regression: 330 pass, 0 fail, 0 skip.
- ESLint, Prettier, HTML validator: passed.
- Current browser launch unavailable: installed Chromium launcher points to absent binary; Firefox/Playwright binaries absent. Cannot claim Windows browser or Lighthouse retest passed here.
- Manual axe incomplete contrast, actual keyboard behavior, responsive initial layout, API data and deployment performance remain acceptance checks.

## Retest on Windows

Keep Live Server on the same origin (127.0.0.1:5500), apply package paths and run:

```powershell
npm test
npm run lint
npm run format:check
npm run qa:html
npm run qa:browser
npm run qa:lighthouse
```

Expected browser acceptance: 180 PASS (144 page checks plus 36 keyboard flows), no FAIL/BLOCKED, with incomplete axe entries manually reviewed. Lighthouse: all 8 pass with Performance >=85, Accessibility >=90, Best Practices >=90, SEO >=80. Repeat Lighthouse if a score varies and check actual report details. Verify profile names, mobile menu, all modal views, fallback and refreshed quote attribution, Upcoming persisted group state and Dashboard/Settings card layout manually. Do not merge or release on an unsuccessful retest.
