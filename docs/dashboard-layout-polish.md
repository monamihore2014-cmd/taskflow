# Dashboard layout polish and task previews

## Changes

- Keep the five statistics and completion bar. Use independent rows for priority, categories, Today's Tasks and Recently Completed, eliminating the old coupled grid rows that left large blank areas whenever adjacent card heights differed.
- Priority and category summaries use compact responsive label/count/bar tiles. All configured categories remain represented (including zero counts) and long names wrap.
- Task lists are full width. The task preview shows at most five incomplete tasks due today, ordered by priority; the recent preview retains the five most recent completions. Both show a View all link and a truthful showing-N-of-total label only when the total exceeds the preview. No links appear for empty, recovery, or fully displayed lists.
- The links navigate to Tasks with a fresh Due today or Completed status filter. The existing search/category/priority filters are cleared for that navigation, the saved default sort remains, and the resulting filter persists in session storage. Normal Tasks navigation continues to restore the previous view. Due today uses the local calendar, excludes completed tasks, and is available in the status dropdown.
- Quote and weather are paired in a responsive row after the task sections; if one is disabled the other fills the row, and if both are disabled no empty grid track remains. Quote refresh sits with the widget heading. No changes to the domain model, primary storage, API services or shared navigation.

## Verification

333 automated tests passed; 0 failures, 0 skipped. ESLint, Prettier and HTML validation passed. Real browser and Lighthouse retests are required on Windows (browser executables are unavailable in this workspace). The targeted card-layout QA script now also checks capped lists, full-width sections and filtered navigation using isolated synthetic data.

## Manual checks

1. Open Dashboard at 320, 375, 768, 1024, 1440 and 1920px in all three themes. No large adjacent-card gap, overflow or empty track.
2. Confirm Today and Recent previews at zero, one, five and six-plus records. Click View all for each and check the filtered Tasks table/cards and result count.
3. With existing Tasks search and filters active, navigate to Dashboard, then View all; the new status should override the unrelated filters. Clear filters and verify the normal list is restored.
4. Complete/reopen/categorize tasks; totals and previews should update immediately. Toggle quote/weather separately and together.
5. Rerun the full browser and Lighthouse QA before release; no acceptance thresholds were changed.
