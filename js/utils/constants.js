// Shared data contract from docs/data-model.md.
export const STORAGE_KEY = "taskflow:data";
export const SCHEMA_VERSION = 1;
export const THEME_MODES = Object.freeze(["light", "dark", "system"]);
export const DEFAULT_THEME = "system";

export function createDefaultData() {
    return {
        schemaVersion: SCHEMA_VERSION,
        tasks: [],
        categories: ["Work", "Study", "Personal", "Health", "Other"].map(
            (name) => ({ id: name.toLowerCase(), name, isDefault: true })
        ),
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
