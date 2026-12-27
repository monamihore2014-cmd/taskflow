# Release performance corrections

## Evidence and changes

The final pre-fix browser run passed 180/180 checks. The Lighthouse mobile Dashboard run scored 83, below the unchanged 85 minimum, while the desktop Dashboard scored 85. All other Lighthouse audits passed and all accessibility, best-practices and SEO category scores were 100.

The mobile report recorded FCP/LCP of 3.475 seconds and identified three render-blocking stylesheets: Bootstrap, TaskFlow styles and the external Bootstrap Icons stylesheet. The external stylesheet and font were about 142 KB transferred together; the Lighthouse estimate of 1.72 seconds of potential savings applied to all reported blocking stylesheets and must not be represented as an observed improvement. The desktop report recorded CLS of 0.285, almost entirely attributed to main-content movement.

The patch:

- Replaces the external Bootstrap Icons stylesheet on every page with the same official Bootstrap Icons 1.11.3 icon designs and codepoints, served locally.
- Ships a 45-glyph WOFF subset (5,720 bytes) and small stylesheet (2,731 bytes), with font preload and an explicit 1em icon width. Font and CSS together are 8,451 bytes, excluding HTTP headers. The full Bootstrap CSS and JavaScript remain unchanged.
- Reserves the desktop sidebar's existing 220px width immediately by removing the initial hidden attribute from its empty container. The existing mobile breakpoint still hides it below 992px. Shared navigation continues to render in the same location.
- Keeps all Dashboard, custom category, protected category, task, widget, theme and navigation functionality. No AppState, API, query, or persistence logic is changed.

## Vendor asset maintenance

Source: Bootstrap Icons release v1.11.3, https://github.com/twbs/icons/tree/v1.11.3/font (MIT). The original license is included in vendor/bootstrap-icons/LICENSE. The font is derived from font/fonts/bootstrap-icons.woff in that release. Its mappings are preserved from font/bootstrap-icons.css; the glyphs themselves have not been redrawn.

If a new icon is introduced, update the subset rather than inventing a codepoint. Obtain the original release font and stylesheet, include the additional upstream mapping and rebuild the font with FontTools (standalone development utility; not required by the application):

1. Use the original CSS to obtain the hexadecimal codepoints for all icon rules in vendor/bootstrap-icons/bootstrap-icons.css, plus the new icon.
2. Run `pyftsubset path/to/original/bootstrap-icons.woff --unicodes=U+...,U+... --flavor=woff --output-file=vendor/bootstrap-icons/bootstrap-icons.woff` with the complete codepoint list.
3. Copy the new original icon rule to the subset stylesheet, retaining the existing font-face, license and base icon styles.
4. Run `npm test` and visually verify the glyph in both themes.

Alternatively, restore a complete locally vendored official release font and matching stylesheet; update the size regression test intentionally if choosing that approach. No package install or build step is necessary for the supplied patch.

## Release verification

Run the existing gates without editing the Lighthouse thresholds:

```powershell
Remove-Item Env:TASKFLOW_QA_URL -ErrorAction SilentlyContinue
npm test
npm run lint
npm run format:check
npm run qa:html
npm run qa:browser
npm run qa:lighthouse
```

Stop the release if the Dashboard mobile performance score remains below 85, a browser test fails, or visible icons cannot be rendered. Compare new Dashboard FCP, LCP and CLS to the supplied baseline. Manually verify the shared sidebar, navigation, category add/rename/delete and protection, quote refresh, weather icon conditions, Light/Dark/System themes, and mobile layout. The browser matrix and Lighthouse need a working local browser; passing source tests alone does not establish the final measurement.

## Patch validation

- Node automated regression suite: 345/345 passed (341 existing plus four release-performance tests).
- ESLint: passed.
- Prettier check: passed.
- HTML validation: passed for all four pages.
- FontTools verified the generated WOFF character map exactly matches the 45 stylesheet mappings. The QA server test confirmed the stylesheet and font are served successfully with their expected MIME types.
- Fresh Playwright and Lighthouse: not run in the patch workspace because there are no usable installed browser executables. The latest supplied 180/180 result remains pre-patch evidence.
