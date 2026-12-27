import { SCHEMA_VERSION, createDefaultData, isThemeMode } from "./constants.js";
import { ValidationError, validateId, validateCategoryName } from "./validation.js";
import { TaskManager } from "../models/task-manager.js";

function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function validateCategories(categories) {
    if (!Array.isArray(categories)) {
        throw new ValidationError("categories", "Categories must be an array.");
    }

    const ids = new Set();
    const names = new Set();
    const defaults = createDefaultData().categories;
    const result = categories.map((category) => {
        if (
            !isRecord(category) ||
            typeof category.name !== "string" ||
            typeof category.isDefault !== "boolean"
        ) {
            throw new ValidationError("categories", "Invalid category record.");
        }

        const id = validateId(category.id);
        const name = validateCategoryName(category.name);
        if (name !== category.name) {
            throw new ValidationError("categories", "Category names must contain 2–30 characters.");
        }

        const normalizedName = name.toLowerCase();
        if (ids.has(id) || names.has(normalizedName)) {
            throw new ValidationError("categories", "Category IDs and names must be unique.");
        }

        const protectedCategory = defaults.find((entry) => entry.id === id);
        if (protectedCategory) {
            if (name !== protectedCategory.name || !category.isDefault) {
                throw new ValidationError("categories", "Protected categories cannot be changed.");
            }
        } else if (
            category.isDefault ||
            defaults.some((entry) => entry.name.toLowerCase() === normalizedName)
        ) {
            throw new ValidationError("categories", "Invalid use of a protected category.");
        }

        ids.add(id);
        names.add(normalizedName);
        return { id, name, isDefault: category.isDefault };
    });

    if (defaults.some((entry) => !ids.has(entry.id))) {
        throw new ValidationError("categories", "Protected categories must be present.");
    }

    return result;
}

export function validateSettings(settings) {
    if (!isRecord(settings)) {
        throw new ValidationError("settings", "Invalid settings.");
    }
    const { userName, theme, weatherCity, temperatureUnit, showQuote, showWeather, defaultSort } =
        settings;

    if (typeof userName !== "string" || userName.trim().length > 40) {
        throw new ValidationError("userName", "Display name must contain at most 40 characters.");
    }
    if (!isThemeMode(theme)) {
        throw new ValidationError("theme", "Choose Light, Dark or System.");
    }
    if (typeof weatherCity !== "string" || !weatherCity.trim()) {
        throw new ValidationError("weatherCity", "Enter a weather city.");
    }
    if (!["celsius", "fahrenheit"].includes(temperatureUnit)) {
        throw new ValidationError("temperatureUnit", "Invalid temperature unit.");
    }
    if (typeof showQuote !== "boolean" || typeof showWeather !== "boolean") {
        throw new ValidationError("widgets", "Widget preferences must be boolean.");
    }
    if (
        !isRecord(defaultSort) ||
        !["dueDate", "priority", "createdAt", "title"].includes(defaultSort.field) ||
        !["asc", "desc"].includes(defaultSort.direction)
    ) {
        throw new ValidationError("defaultSort", "Invalid default sort preference.");
    }

    return {
        userName: userName.trim(),
        theme,
        weatherCity: weatherCity.trim(),
        temperatureUnit,
        showQuote,
        showWeather,
        defaultSort: { field: defaultSort.field, direction: defaultSort.direction }
    };
}

// Returns a detached, canonical plain-JSON snapshot, never Task instances.
export function validateAppData(data) {
    if (!isRecord(data) || data.schemaVersion !== SCHEMA_VERSION) {
        throw new ValidationError("schemaVersion", "Unsupported application data format.");
    }
    const categories = validateCategories(data.categories);
    const settings = validateSettings(data.settings);
    const tasks = new TaskManager(data.tasks, categories).toJSON();

    return { schemaVersion: SCHEMA_VERSION, tasks, categories, settings };
}
