# TaskFlow — Data model

Reference: TaskFlow capstone PDF, sections 4, 5, 6.7–6.10 and 8.
This document describes the data contract and defaults reflected in the supplied release snapshot.

## Task

| Property    | Type                  | Rules                                                     |
| ----------- | --------------------- | --------------------------------------------------------- |
| id          | string                | Unique, immutable; generate new IDs for import collisions |
| title       | string                | Trimmed, 3–100 characters, required                       |
| description | string                | Optional; empty string allowed, maximum 500 characters    |
| category    | string                | Existing category name                                    |
| priority    | string                | Low, Medium or High; default Medium                       |
| dueDate     | string or null        | Valid YYYY-MM-DD local calendar date, or null             |
| completed   | boolean               | Default false                                             |
| completedAt | ISO timestamp or null | Set on completion; clear on reopening                     |
| createdAt   | ISO timestamp         | Set once                                                  |
| updatedAt   | ISO timestamp         | Set on edit and completion changes                        |

Status is derived, not stored: completed first; otherwise overdue if dueDate is before the local current date; otherwise active. The Active filter includes incomplete overdue tasks. Overdue is a subset of Active. Due Today statistics and Upcoming groups use incomplete tasks; total includes all tasks. Completion percentage is zero when total is zero.

## Category

| Property  | Type    | Rules                                                 |
| --------- | ------- | ----------------------------------------------------- |
| id        | string  | Unique                                                |
| name      | string  | Trimmed, 2–30 characters; case-insensitive uniqueness |
| isDefault | boolean | Default categories cannot be renamed or deleted       |

Protected defaults: Work, Study, Personal, Health, Other. Renaming a custom category updates associated task category names; deleting it reassigns those tasks to Other in the same saved update. Stable default IDs: work, study, personal, health, other (reserve these IDs).

## Settings

| Property        | Type                     | Default                                                |
| --------------- | ------------------------ | ------------------------------------------------------ |
| userName        | string; optional; max 40 | Empty string (generic greeting)                        |
| theme           | light / dark / system    | system                                                 |
| weatherCity     | string                   | Kolkata (changeable; verify against API before saving) |
| temperatureUnit | celsius / fahrenheit     | celsius                                                |
| showQuote       | boolean                  | true                                                   |
| showWeather     | boolean                  | true                                                   |
| defaultSort     | object                   | { field: "dueDate", direction: "asc" }                 |

Sort fields: dueDate, priority, createdAt, title. Directions: asc, desc. This object representation and specific defaults are implementation decisions. No email or account record: this app has no backend or authentication.

## Storage contract

- localStorage: key taskflow:data contains { schemaVersion: 1, tasks: [], categories: [], settings: {} }. Populate the protected categories and settings on first load. Use taskflow:api-cache for validated widget cache values and expiry timestamps.
- sessionStorage: taskflow:tasks-view stores search, status, category, priority, sort; taskflow:upcoming-view stores accordion state.
- Memory only: form/modals, selected task IDs, in-flight requests and transient feedback.
- Only StorageService reads/writes browser storage. Persist changes promptly and report failures; do not silently lose valid data.
- Rehydrate Task instances from validated JSON via Task.fromJSON(); do not treat parsed plain objects as instances.
- A corrupt or unsupported saved document triggers recovery mode with safe defaults for display and blocks ordinary writes. Explicitly confirmed replace or reset can recover unreadable data under the storage-service recovery rules. A failed import leaves existing data untouched.

## Date and sorting rules

Keep due dates as calendar strings rather than UTC timestamps. Compare local calendar components; calculate calendar-day differences without assuming every local day lasts 24 hours. ISO timestamps are reserved for audit fields. Show localized dates and meaningful relative labels. Allow a past due date with a visible warning; identical task titles are allowed. A no-change edit preserves updatedAt. Order upcoming groups: Overdue, Today, Tomorrow, This Week, Later, No Due Date; use Monday–Sunday local week boundaries, with Today and Tomorrow taking precedence. Complete tasks are excluded. Put null due dates last in both sort directions; priority rank Low < Medium < High. Tasks page sorting preserves input order for equal sort keys; Upcoming groups sort by due date, descending priority, creation timestamp and ID.

## Data exchange and validation

Export schemaVersion, tasks, categories and settings as one JSON document (not cache or view state). Validate the entire file, supported schema version, types, lengths, dates, IDs, category references and protected defaults before any write. Merge or replace only after a preview/confirmation; for merge, reconcile category names case-insensitively and generate fresh unique task IDs for collisions. Retain current settings on merge unless the user explicitly chooses imported settings. For replace, restore protected defaults. Reject invalid files and report storage failure. A sample-data action requires confirmation before adding demo data; reset requires typed confirmation and restores the default state while clearing only TaskFlow storage.

In a valid task, completed agrees with the presence of completedAt, updatedAt is not earlier than createdAt, and completedAt (when present) is between createdAt and updatedAt.

Storage is local to the browser and origin. Exported backups contain application data only; they exclude API cache and session view state. Production data will not automatically migrate from localhost. See [architecture](architecture.md) for state ownership and persistence responsibilities.
