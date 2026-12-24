# TaskFlow

TaskFlow is a personal productivity capstone web application for organizing daily tasks, tracking progress and reviewing upcoming deadlines. It is designed to run entirely in the browser using a modular vanilla JavaScript architecture.

**Status:** Responsive static UI implemented for
Dashboard, Tasks, Upcoming and Settings.

Shared navigation and Light, Dark and System theme
preferences are implemented.

Dynamic task management, settings persistence,
API integration, testing and deployment are pending.

## Planned features

- Dashboard with greeting, task statistics, completion progress, today's tasks, recent completions, quote and weather widgets.
- Tasks page with create/edit/delete/complete actions, search, filters, sorting and bulk actions.
- Upcoming page grouping active tasks into Overdue, Today, Tomorrow, This Week, Later and No Due Date.
- Settings for display name, theme, widget preferences, weather city and units, categories and data management.
- JSON import/export, sample data, reset confirmation and browser persistence.

## Technology

HTML5, CSS3, Bootstrap 5.3, Bootstrap Icons, vanilla JavaScript (ES2020+ modules), localStorage, sessionStorage, Git and GitHub. No backend or authentication.

## Getting started

Clone the repository, enter the project folder, and start a local web server (for example VS Code Live Server, or Python if installed):

    git clone https://github.com/monamihore2014-cmd/taskflow.git
    cd taskflow
    python -m http.server 8000

Open http://localhost:8000. Do not open the HTML files using file:// because JavaScript modules require a web server. The current pages are starter files, not a finished app. Bootstrap is currently loaded from a CDN.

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
- [Data model plan](docs/data-model.md)
- [Architecture plan](docs/architecture.md)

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
- All state must be validated before persistence or import.
- Theme, API providers, QA results, final screenshots and deployment will be documented after implementation.

## Live demo

Pending deployment. Add the verified live URL here before submission.

## Resources and credits

- [Bootstrap](https://getbootstrap.com/) and [Bootstrap Icons](https://icons.getbootstrap.com/) for styling and icons.
- Course TaskFlow capstone specification for requirements.
- AI-assisted wireframe references and planning drafts: review and disclose assistance in accordance with instructor policy; confirm permission before submission.
- Quote and weather API providers: pending selection and attribution.

## Future improvements

Consider optional enhancements only after core requirements are complete and tested.
