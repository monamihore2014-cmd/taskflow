export const STORAGE_KEY = "taskflow:data";
export const TASKS_VIEW_KEY = "taskflow:tasks-view";
export const UPCOMING_VIEW_KEY = "taskflow:upcoming-view";
export const UPCOMING_GROUP_KEYS = Object.freeze([
    "overdue",
    "today",
    "tomorrow",
    "this-week",
    "later",
    "no-due-date"
]);
export const DEFAULT_UPCOMING_OPEN = Object.freeze(["overdue", "today"]);
export const SCHEMA_VERSION = 1;
export const THEME_MODES = Object.freeze(["light", "dark", "system"]);
export const DEFAULT_THEME = "system";
export const TASK_PRIORITIES = Object.freeze(["Low", "Medium", "High"]);
export const DEFAULT_PRIORITY = "Medium";
export const TASK_LIMITS = Object.freeze({
    TITLE_MIN: 3,
    TITLE_MAX: 100,
    DESCRIPTION_MAX: 500
});
export const TASK_STATUSES = Object.freeze({
    ACTIVE: "active",
    COMPLETED: "completed",
    OVERDUE: "overdue"
});
export function createDefaultData() {
    return {
        schemaVersion: SCHEMA_VERSION,
        tasks: [],
        categories: ["Work", "Study", "Personal", "Health", "Other"].map((name) => ({
            id: name.toLowerCase(),
            name,
            isDefault: true
        })),
        settings: {
            userName: "",
            theme: DEFAULT_THEME,
            weatherCity: "Kolkata",
            temperatureUnit: "celsius",
            showQuote: true,
            showWeather: true,
            defaultSort: { field: "dueDate", direction: "asc" }
        }
    };
}
export function isThemeMode(value) {
    return THEME_MODES.includes(value);
}

export const API_CACHE_KEY = "taskflow:api-cache";
export const API_CONFIG = Object.freeze({
    geocodingUrl: "https://geocoding-api.open-meteo.com/v1/search",
    weatherUrl: "https://api.open-meteo.com/v1/forecast",
    quoteUrl: "https://dummyjson.com/quotes/random",
    timeoutMs: 10_000,
    weatherTtlMs: 15 * 60_000,
    weatherStaleMs: 24 * 60 * 60_000,
    retryMs: 60_000,
    maxCacheEntries: 20
});
