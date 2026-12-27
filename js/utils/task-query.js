import { TASK_PRIORITIES } from "./constants.js";
import { localDateKey } from "./dates.js";

const SORT_FIELDS = ["dueDate", "priority", "createdAt", "title"];
const DIRECTIONS = ["asc", "desc"];
const titleCollator = new Intl.Collator(undefined, { sensitivity: "base" });
const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// The empty category value is reserved for all categories, including when a
// user creates a category named "all".
export function createTaskQuery(defaultSort = {}) {
    return {
        search: "",
        status: "all",
        category: "",
        priority: "all",
        sortBy: SORT_FIELDS.includes(defaultSort?.field) ? defaultSort.field : "dueDate",
        direction: DIRECTIONS.includes(defaultSort?.direction) ? defaultSort.direction : "asc"
    };
}

// Clear filters resets both filters and the sort controls to saved defaults.
export function isDefaultTaskQuery(query, defaultSort) {
    const defaults = createTaskQuery(defaultSort);
    return Object.keys(defaults).every((key) => query[key] === defaults[key]);
}

function compareTasks(a, b, field, direction) {
    // Undated tasks stay last regardless of sort direction.
    if (field === "dueDate") {
        if (a.dueDate === null) return b.dueDate === null ? 0 : 1;
        if (b.dueDate === null) return -1;
    }

    let result;
    switch (field) {
        case "priority":
            result = compare(
                TASK_PRIORITIES.indexOf(a.priority),
                TASK_PRIORITIES.indexOf(b.priority)
            );
            break;
        case "createdAt":
            result = compare(Date.parse(a.createdAt), Date.parse(b.createdAt));
            break;
        case "title":
            result = titleCollator.compare(a.title, b.title);
            break;
        default:
            result = compare(a.dueDate, b.dueDate);
    }
    return direction === "desc" ? -result : result;
}

// Pure query over validated Task instances. Filters combine with AND;
// search matches the title OR description. Sort a fresh array, never AppState.
export function queryTasks(tasks, query = {}, now = new Date()) {
    const { search, status, category, priority, sortBy, direction } = {
        ...createTaskQuery(),
        ...query
    };
    const term = search.trim().toLowerCase();
    const todayKey = localDateKey(now);
    const field = SORT_FIELDS.includes(sortBy) ? sortBy : "dueDate";
    const order = DIRECTIONS.includes(direction) ? direction : "asc";

    return tasks
        .filter(
            (task) =>
                (!term ||
                    task.title.toLowerCase().includes(term) ||
                    task.description.toLowerCase().includes(term)) &&
                (status === "all" ||
                    (status === "today"
                        ? !task.completed && task.dueDate === todayKey
                        : status === "active"
                          ? !task.completed
                          : task.status === status)) &&
                (category === "" || task.category === category) &&
                (priority === "all" || task.priority === priority)
        )
        .sort((a, b) => compareTasks(a, b, field, order));
}
// Validate session-only query state before restoring it into controls.
export function normalizeTaskQuery(value, defaultSort) {
    const defaults = createTaskQuery(defaultSort);
    if (!value || typeof value !== "object" || Array.isArray(value)) return defaults;
    return {
        search: typeof value.search === "string" ? value.search : defaults.search,
        status: ["all", "active", "completed", "overdue", "today"].includes(value.status)
            ? value.status
            : defaults.status,
        category: typeof value.category === "string" ? value.category : defaults.category,
        priority: ["all", ...TASK_PRIORITIES].includes(value.priority)
            ? value.priority
            : defaults.priority,
        sortBy: SORT_FIELDS.includes(value.sortBy) ? value.sortBy : defaults.sortBy,
        direction: DIRECTIONS.includes(value.direction) ? value.direction : defaults.direction
    };
}

// Dashboard deep links start with a fresh query rather than inheriting unrelated filters.
export function dashboardTaskQuery(searchParams, defaultSort) {
    const view = searchParams.get("view");
    return view === "today" || view === "completed"
        ? { ...createTaskQuery(defaultSort), status: view }
        : null;
}
