import { TASK_LIMITS, TASK_PRIORITIES } from "./constants.js";

export class ValidationError extends Error {
    constructor(field, message) {
        super(message);
        this.name = "ValidationError";
        this.field = field;
    }
}

export function validateTitle(value) {
    if (typeof value !== "string") {
        throw new ValidationError("title", "Task title must be text.");
    }
    const title = value.trim();
    if (title.length < TASK_LIMITS.TITLE_MIN || title.length > TASK_LIMITS.TITLE_MAX) {
        throw new ValidationError("title", "Task title must contain 3–100 characters.");
    }
    return title;
}

export function validateDescription(value = "") {
    if (typeof value !== "string") {
        throw new ValidationError("description", "Task description must be text.");
    }
    const description = value.trim();
    if (description.length > TASK_LIMITS.DESCRIPTION_MAX) {
        throw new ValidationError("description", "Description cannot exceed 500 characters.");
    }
    return description;
}

export function validatePriority(value) {
    if (!TASK_PRIORITIES.includes(value)) {
        throw new ValidationError("priority", "Choose Low, Medium or High.");
    }
    return value;
}

// User-entered names are trimmed before validation; stored data stays canonical.
export function validateCategoryName(value) {
    if (typeof value !== "string") {
        throw new ValidationError("categories", "Category name must be text.");
    }
    const name = value.trim();
    if (name.length < 2 || name.length > 30) {
        throw new ValidationError("categories", "Category names must contain 2–30 characters.");
    }
    return name;
}

// Category membership is determined by the current category collection.
export function validateCategory(value, categories) {
    const name = typeof value === "string" ? value.trim() : "";
    if (
        !name ||
        !Array.isArray(categories) ||
        !categories.some((category) => category.name === name)
    ) {
        throw new ValidationError("category", "Choose an existing category.");
    }
    return name;
}

export function validateDueDate(value) {
    if (value === null) return null;
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        value.startsWith("0000-")
    ) {
        throw new ValidationError("dueDate", "Enter a valid date.");
    }
    // UTC is used only to validate the calendar date, not to store a due time.
    const date = new Date(value + "T00:00:00.000Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new ValidationError("dueDate", "Enter a valid calendar date.");
    }
    return value;
}

export function validateId(value) {
    if (typeof value !== "string" || !value.trim() || value.trim() !== value) {
        throw new ValidationError("id", "Invalid task ID.");
    }
    return value;
}

// The application writes canonical UTC ISO timestamps using toISOString().
export function validateTimestamp(value, field) {
    const date = typeof value === "string" ? new Date(value) : new Date(NaN);
    if (!Number.isFinite(date.getTime()) || date.toISOString() !== value) {
        throw new ValidationError(field, "Invalid task timestamp.");
    }
    return value;
}
