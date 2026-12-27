# TaskFlow — Implemented architecture

Reference: TaskFlow capstone PDF, sections 3, 6, 8–11 (as recorded in the existing architecture notes). Vanilla ES2020+ modules, Bootstrap 5.3 and one custom stylesheet. No framework, backend, authentication or database.

## Module map

| File / directory                                     | Responsibility                                                                                                 |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| index.html, tasks.html, upcoming.html, settings.html | Semantic page shells, metadata and one entry module each                                                       |
| css/style.css                                        | Shared tokens, Bootstrap overrides, both themes and responsive layout                                          |
| js/pages/dashboard.js                                | Initialize shared layout; render greeting, statistics, Today, recent completions and widgets                   |
| js/pages/tasks.js                                    | Initialize shared layout, search/filter/sort session state, bulk selection and task actions                    |
| js/pages/upcoming.js                                 | Render active tasks in six date groups; persist accordion state                                                |
| js/pages/settings.js                                 | Bind preferences, categories and import/export/reset controls                                                  |
| js/models/task.js                                    | Task class, validation, timestamps, serialization and rehydration                                              |
| js/models/task-manager.js                            | Task collection and domain rules: CRUD, selection-independent bulk operations, queries, sorting and statistics |
| js/services/storage-service.js                       | All localStorage/sessionStorage I/O, schema and error handling                                                 |
| js/services/app-state.js                             | One shared state instance per page; coordinate task/category/settings updates and persistence                  |
| js/services/data-service.js                          | Validates backups, serializes exports, prepares import/sample/reset candidates; no storage I/O                 |
| js/services/api-service.js                           | Common request behavior (timeout, status and response handling); only API layer calls fetch                    |
| js/services/quote-service.js                         | Quote request, validation and cache                                                                            |
| js/services/weather-service.js                       | City lookup and current weather request, validation, units and cache                                           |
| js/ui/layout.js                                      | Reusable navbar, footer, global Add Task trigger, skip link and active nav                                     |
| js/ui/task-form.js                                   | Reusable add/edit modal, field errors and task detail view                                                     |
| js/ui/feedback.js                                    | Reusable confirmation modal, accessible toast notifications                                                    |
| js/ui/theme.js                                       | Bootstrap color modes and system preference changes                                                            |
| js/ui/task-renderer.js                               | Text-safe task row/card rendering; shared category and priority presentation                                   |
| js/utils/constants.js                                | Storage keys, limits, default values, API configuration                                                        |
| js/utils/dates.js                                    | Local calendar date keys                                                                                       |
| js/utils/upcoming-groups.js                          | Calendar-day arithmetic, week boundaries, grouping and ordering                                                |
| js/utils/task-query.js                               | Search, combined filters, sorting and Dashboard deep-link queries                                              |
| js/utils/validation.js                               | Pure reusable validators and custom ValidationError                                                            |
| js/utils/debounce.js                                 | Closure-based debounced search                                                                                 |

The shared page initializer and AppState coordinate these implemented modules. Keep models free of DOM and storage access. UI renders state and emits intent; domain/services enforce rules. State changes produce new snapshots, not mutated shared arrays. No global app variables.

## Data flow

Page entry -> shared layout and services -> StorageService validates/reloads data -> AppState + TaskManager build Task instances -> UI renders.
User event -> UI reads form/intent -> domain validation -> state coordinator persists next snapshot using StorageService -> publish successful state -> re-render relevant views and show feedback. On write failure, keep the previous committed state and report the issue.

On page navigation, each entry reconstructs the same persisted state. Apply theme on initialization; system mode follows device theme. Dashboard changes update through AppState subscriptions without a full reload. Dashboard and Settings share category creation and rename/delete dialog handlers in js/ui/category-settings.js. The pure Dashboard projection lives in js/utils/dashboard-stats.js, while js/ui/dashboard-renderer.js creates category cards and task previews. Widget requests run independently of initial page rendering.

## OOP and state ownership

- Task: private fields, validated getters, static fromJSON factory and serialization.
- TaskManager: private task collection; pure queries and new snapshots for updates.
- StorageService: encapsulates storage methods and errors.
- AppState composes TaskManager and StorageService; category and settings updates coordinate here.
- QuoteService and WeatherService expose a shared load() interface with distinct implementation, using a common ApiService for meaningful composition and polymorphism.
- DataService owns backup file validation/parsing, export serialization, and import/sample/reset candidate construction using pure data-management utilities. AppState composes DataService, owns preview identity and revision checks, and commits via StorageService. DataService never writes storage or accesses the DOM.
- ValidationError extends Error for field-level errors. This supplies the required custom error, getter, static member, encapsulation and composition without unnecessary inheritance.

## UI and technical constraints

Use Bootstrap navbar, forms, badges, cards, modals, progress, accordion/collapse, offcanvas/dropdown, toasts and spinners. Build one shared navigation/footer implementation (not four copies); preserve approved wireframe identity. Make keyboard flow, focus restoration, announcements, labels, contrast and touch targets testable. All user text uses textContent or safe DOM methods, never raw HTML. Use addEventListener and delegation; no inline styles/handlers or browser alert/confirm/prompt. Handle empty, loading, error, success and disabled states. No API secrets in source; choose accessible keyless/free API providers after checking terms, CORS and response format. Cache/offline fallback and request timeout should not block other content.

## Delivery and acceptance sequence

1. Static layout and light/dark/system foundations.
2. Domain, storage and CRUD with validation.
3. Tasks filtering/sorting/session restoration and bulk actions.
4. Dashboard and Upcoming.
5. Widgets, settings, categories and data management.
6. QA: at least 30 manual tests, at least 10 specified edge cases, two browsers; widths 320, 375, 768, 1024, 1440 and check up to 1920px. Lighthouse per page: performance 85+, accessibility 90+, best practices 90+, SEO 80+. Save screenshots and test results in docs.
7. Deploy and update README with live URL, screenshots, actual architecture, decisions and known limitations.

Use meaningful incremental commits (minimum 25 per PDF) and feature branches where practical. Implement and review each module yourself; be ready to explain code and trade-offs in the viva.

## Release and deployment

GitHub Pages is configured to publish `main` from `/ (root)`. The four static entry pages use relative resource paths, with Bootstrap and Bootstrap Icons vendored under `vendor/`. No application build step or backend is required. Browser storage is origin-specific; a local development server and the production site do not share saved tasks. Weather and quote requests require network access.

See [test results](test-results.md), [test plan](test-plan.md) and [release checklist](release-checklist.md) for recorded verification and outstanding release gates. The recorded local automation passed 180 browser checks and eight Lighthouse audits; production verification remains pending.
