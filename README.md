# TaskFlow

TaskFlow is a personal productivity capstone web application for organizing daily tasks, tracking progress and reviewing upcoming deadlines. It is designed to run entirely in the browser using a modular vanilla JavaScript architecture.

**Status:** Responsive Dashboard, Tasks, Upcoming and Settings pages. Dynamic task management, shared navigation, Light/Dark/System themes, Dashboard weather and quote widgets, and profile, appearance, sorting and widget preferences, category management, and JSON backup/import, sample data and reset are implemented. The latest recorded local browser and Lighthouse QA runs passed. GitHub Pages is configured to publish from main / (root); deployment success and manual production acceptance still require verification. See the release checklist.

## Features

- Dashboard with greeting, task statistics, completion progress, today's tasks, recent completions, conditional View all links, category creation/rename/delete, quote and weather widgets.
- Tasks page with create/edit/delete/complete actions, search, filters, sorting and bulk actions.
- Upcoming page grouping active tasks into Overdue, Today, Tomorrow, This Week, Later and No Due Date.
- Settings for display name, theme, widget preferences, weather city and units, default sorting and custom category management.
- JSON import/export (merge or replace), sample tasks and typed reset confirmation. Browser persistence is implemented.

## Technology

HTML5, CSS3, Bootstrap 5.3, Bootstrap Icons, vanilla JavaScript (ES2020+ modules), localStorage, sessionStorage, Git and GitHub. No backend or authentication.

## Getting started

Clone the repository, enter the project folder, and start a local web server (for example VS Code Live Server, or Python if installed):

    git clone https://github.com/monamihore2014-cmd/taskflow.git
    cd taskflow
    python -m http.server 8000

Open http://localhost:8000. Do not open the HTML files using file:// because JavaScript modules require a web server. TaskFlow is a client-side task management application built as a static web project using vanilla JavaScript and Bootstrap 5.3, without a backend or application build step. Bootstrap 5.3.3 CSS and JavaScript are vendored under vendor/bootstrap (MIT license included); Bootstrap Icons 1.11.3 is also self-hosted under vendor/bootstrap-icons (MIT license included), with a 45-glyph font subset covering current TaskFlow icons. Both work without CDN requests or a build step. Weather and quote APIs still require network access.

## Project structure

- index.html, tasks.html, upcoming.html, settings.html — page entry points
- assets/images — visual assets
- css/style.css — shared custom CSS
- js/models — domain classes
- js/services — persistence, state and APIs
- js/ui — shared layout and rendering
- js/pages — page entry modules
- js/utils — constants, validation and helpers
- docs/wireframes — approved design references
- [Data model](docs/data-model.md)
- [Architecture](docs/architecture.md)

## Approved wireframes

| Page      | Desktop                                                   | Mobile                                                   |
| --------- | --------------------------------------------------------- | -------------------------------------------------------- |
| Dashboard | [Design](docs/wireframes/dashboard-desktop-wireframe.png) | [Design](docs/wireframes/dashboard-mobile-wireframe.png) |
| Tasks     | [Design](docs/wireframes/tasks-desktop-wireframe.png)     | [Design](docs/wireframes/tasks-mobile-wireframe.png)     |
| Upcoming  | [Design](docs/wireframes/upcoming-desktop-wireframe.png)  | [Design](docs/wireframes/upcoming-mobile-wireframe.png)  |
| Settings  | [Design](docs/wireframes/settings-desktop-wireframe.png)  | [Design](docs/wireframes/settings-mobile-wireframe.png)  |

Dashboard and Tasks use the revised references; Upcoming and Settings retain their original designs. The capstone PDF governs functionality even where a wireframe omits a required control. Wireframes are visual references, not completed screenshots.

## Design decisions and limitations

- Due dates are calendar-only; timestamps record creation, update and completion.
- Browser storage is local to a browser/origin; no cross-device synchronization.
- All state must be validated before persistence or import. Ordinary writes compare the last loaded snapshot with current storage to reject stale-tab writes; refresh after another tab changes data. This comparison is not a distributed lock.
- Task search is debounced (200 ms). Search, filters and sort are stored for the current browser session; a new session starts from the saved default sorting preference. Active includes all incomplete tasks (including overdue). Clear filters restores saved defaults.
- Past due dates are accepted with an inline warning; descriptions show a character limit counter. Dates use the browser locale.
- Settings saves the optional display name (up to 40 characters), derived initials, theme, default sorting, and Dashboard widget preferences through AppState. Theme changes save immediately; the other sections use their existing Save buttons.
- Changed weather cities are verified via Open-Meteo geocoding before the widget settings group is committed. The first matching place is displayed as verification; the original trimmed city query is saved. A failed lookup or storage write leaves the previous preferences unchanged. Changing units or widget visibility without changing the city works offline.
- Weather uses model-based current conditions and daily min/max, caches valid results for 15 minutes, and labels saved readings up to 24 hours old if the service fails. Daily quotes use DummyJSON's sample quote collection with provider-supplied author names, cached until browser-local midnight.
- API cache is separate from task and preference data. Open-Meteo's public endpoint is for non-commercial use; review provider terms before commercial deployment.
- Categories: add custom names of 2–30 trimmed characters, with case-insensitive uniqueness. Work, Study, Personal, Health and Other are protected. Renaming updates associated task category names; deleting moves those tasks to Other after confirmation. Both operations update active and completed tasks with one validated storage commit, preserve completion history, and leave all previous data unchanged if saving fails.
- Data management: export a schema-versioned JSON backup (tasks, categories and settings only). Import files up to 5 MB with a preview and explicit confirmation. Merge appends tasks, allocates fresh IDs on collisions, reconciles category names case-insensitively and preserves settings unless the user opts to restore them. Replace restores the validated backup. Duplicate IDs within a backup are invalid. Weather city text is validated against the data schema, not a live API, so backups work offline.
- Sample data adds 12 relative-date tasks (six completed) without overwriting existing records; repeated loads add another set. Reset requires typing RESET and restores the empty default snapshot before clearing only TaskFlow API cache and session view keys. Auxiliary cleanup failures are reported separately; unrelated browser storage is preserved. Explicit replace or reset can recover unreadable saved data.
- Quality assurance evidence is available in [Test Results](docs/test-results.md)
  and the [Lighthouse summary](docs/lighthouse/summary.json). Desktop and mobile application
  screenshots are included in the Screenshots section.

## Automated tests and technical QA

Use Node.js 24.15+ LTS (development tools only; TaskFlow still runs as static HTML/CSS/JS). From the project root:

    npm ci
    npm test
    npm run lint
    npm run format:check
    npm run qa:html

Both automated QA runners start their own non-watching loopback static server. Stop VS Code Live Server for QA and remove any old TASKFLOW_QA_URL environment setting (PowerShell: Remove-Item Env:TASKFLOW_QA_URL -ErrorAction SilentlyContinue). An explicit override must point to a non-reloading local server:

    npx playwright install chromium firefox
    npm run qa:browser
    npm run qa:lighthouse

The browser runner uses synthetic data and writes evidence to the ignored qa-results directory. Lighthouse requires a working local Chrome installation. Neither runner substitutes for a hands-on review of normal, empty, loading/error and actual API states.

See the [manual test plan](docs/test-plan.md), [recorded test results](docs/test-results.md), [Lighthouse summary](docs/lighthouse/summary.json) and [release checklist](docs/release-checklist.md). The latest recorded local browser QA passed 180 of 180 checks across Chromium and Firefox, six viewport widths and three theme preferences. All eight local Lighthouse audits passed the configured thresholds. These results do not establish production or manual acceptance; see the test results for the tested commit and remaining verification.

## Screenshots

The following screenshots are captured application views included in the project archive. They are not evidence of a successful production deployment.

### Desktop

#### Dashboard

![TaskFlow Dashboard desktop](docs/screenshots/application/dashboard-desktop.png)

#### Tasks

![TaskFlow Tasks desktop](docs/screenshots/application/task-desktop.png)

#### Upcoming

![TaskFlow Upcoming desktop](docs/screenshots/application/upcoming-desktop.png)

#### Settings

![TaskFlow Settings desktop](docs/screenshots/application/settings-desktop.png)

### Mobile

| Dashboard                                                           | Tasks                                                      |
| ------------------------------------------------------------------- | ---------------------------------------------------------- |
| ![Dashboard mobile](docs/screenshots/application/dashboard-mob.png) | ![Tasks mobile](docs/screenshots/application/task-mob.png) |

| Upcoming                                                          | Settings                                                          |
| ----------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![Upcoming mobile](docs/screenshots/application/upcoming-mob.png) | ![Settings mobile](docs/screenshots/application/settings-mob.png) |

## Live demo

GitHub Pages is configured to deploy from the `main` branch, `/ (root)`. TaskFlow does not require an application build step.

Expected URL: https://monamihore2014-cmd.github.io/taskflow/

Deployment and production smoke testing have not yet been verified. Replace this note with the verified live link after the Pages workflow succeeds and the production checks are recorded.

## Resources and credits

- [Bootstrap](https://getbootstrap.com/) and [Bootstrap Icons](https://icons.getbootstrap.com/) for styling and icons.
- Course TaskFlow capstone specification for requirements.
- AI-assisted wireframe references and planning drafts: review and disclose assistance in accordance with instructor policy; confirm permission before submission.
- [Open-Meteo](https://open-meteo.com/) weather ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)); displayed temperatures are rounded and labels interpreted. City lookup uses [GeoNames](https://www.geonames.org/).
- [DummyJSON Quotes](https://dummyjson.com/docs/quotes) for the sample quote dataset and supplied author names.

## Future improvements

Consider optional enhancements only after core requirements are complete and tested.
