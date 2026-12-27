import { Task } from "./task.js";
import { ValidationError } from "../utils/validation.js";

const EDITABLE_FIELDS = Object.freeze(["title", "description", "category", "priority", "dueDate"]);

// Use a non-decreasing timestamp even if the device clock moves backward.
function nextTimestamp(task) {
    return new Date(Math.max(Date.now(), Date.parse(task.updatedAt))).toISOString();
}

/**
 * Immutable task collection. Commands return { manager, task }.
 * StorageService/AppState will decide when to persist the new manager.
 */
export class TaskManager {
    #tasks;
    #categories;

    constructor(tasks, categories) {
        if (!Array.isArray(tasks) || !Array.isArray(categories)) {
            throw new ValidationError("tasks", "Tasks and categories must be arrays.");
        }
        if (
            categories.some(
                (category) =>
                    !category ||
                    typeof category.name !== "string" ||
                    !category.name.trim() ||
                    category.name !== category.name.trim()
            )
        ) {
            throw new ValidationError("category", "Invalid category collection.");
        }

        this.#categories = Object.freeze(
            categories.map((category) => Object.freeze({ ...category }))
        );
        const ids = new Set();

        this.#tasks = Object.freeze(
            tasks.map((record) => {
                const task = Task.fromJSON(
                    record instanceof Task ? record.toJSON() : record,
                    this.#categories
                );
                if (ids.has(task.id)) {
                    throw new ValidationError("id", "Duplicate task ID.");
                }
                ids.add(task.id);
                return Object.freeze(task);
            })
        );
    }

    getAll() {
        // A new array; its Task instances are read-only snapshots.
        return [...this.#tasks];
    }

    getById(id) {
        return this.#tasks.find((task) => task.id === id) ?? null;
    }

    toJSON() {
        return this.#tasks.map((task) => task.toJSON());
    }

    #requireTask(id) {
        const task = this.getById(id);
        if (!task) throw new ValidationError("id", "Task not found.");
        return task;
    }

    #replace(task) {
        const manager = new TaskManager(
            this.#tasks.map((current) => (current.id === task.id ? task : current)),
            this.#categories
        );
        return { manager, task: manager.getById(task.id) };
    }

    // Rebuild the task collection against the new category catalog. A category
    // rename or removal is an edit, but preserves identity and completion history.
    withCategories(categories, replacement = null) {
        const now = Date.now();
        const records = this.#tasks.map((task) => {
            if (
                !replacement ||
                task.category !== replacement.from ||
                replacement.from === replacement.to
            ) {
                return task;
            }
            return {
                ...task.toJSON(),
                category: replacement.to,
                updatedAt: new Date(Math.max(now, Date.parse(task.updatedAt))).toISOString()
            };
        });
        return new TaskManager(records, categories);
    }

    create(input) {
        const task = Task.create(input, this.#categories);
        const manager = new TaskManager([...this.#tasks, task], this.#categories);
        return { manager, task: manager.getById(task.id) };
    }

    update(id, changes) {
        const current = this.#requireTask(id);
        if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
            throw new ValidationError("task", "Invalid task changes.");
        }

        const record = current.toJSON();
        for (const [field, value] of Object.entries(changes)) {
            if (!EDITABLE_FIELDS.includes(field) || value === undefined) {
                throw new ValidationError(field, "This field cannot be updated here.");
            }
            record[field] = field === "dueDate" && value === "" ? null : value;
        }

        // Validate before checking for differences: trimmed input can be a no-op.
        const validated = Task.fromJSON(record, this.#categories);
        if (EDITABLE_FIELDS.every((field) => current[field] === validated[field])) {
            return { manager: this, task: current };
        }

        return this.#replace(
            Task.fromJSON(
                {
                    ...validated.toJSON(),
                    updatedAt: nextTimestamp(current)
                },
                this.#categories
            )
        );
    }

    remove(id) {
        const task = this.#requireTask(id);
        const manager = new TaskManager(
            this.#tasks.filter((current) => current.id !== id),
            this.#categories
        );
        return { manager, task };
    }

    complete(id) {
        return this.#setCompletion(id, true);
    }

    reopen(id) {
        return this.#setCompletion(id, false);
    }

    // Validate the entire batch before creating a candidate collection.
    #requireTaskIds(ids) {
        if (!Array.isArray(ids)) {
            throw new ValidationError("ids", "Task IDs must be an array.");
        }
        const unique = new Set();
        for (const id of ids) {
            this.#requireTask(id);
            unique.add(id);
        }
        return unique;
    }

    completeMany(ids) {
        const selected = this.#requireTaskIds(ids);
        const changed = this.#tasks.filter((task) => selected.has(task.id) && !task.completed);
        if (!changed.length) return { manager: this, tasks: [] };

        const changedIds = new Set(changed.map((task) => task.id));
        const now = Date.now();
        const records = this.#tasks.map((task) => {
            if (!changedIds.has(task.id)) return task;
            const timestamp = new Date(Math.max(now, Date.parse(task.updatedAt))).toISOString();
            return {
                ...task.toJSON(),
                completed: true,
                completedAt: timestamp,
                updatedAt: timestamp
            };
        });
        const manager = new TaskManager(records, this.#categories);
        return { manager, tasks: manager.getAll().filter((task) => changedIds.has(task.id)) };
    }

    removeMany(ids) {
        const selected = this.#requireTaskIds(ids);
        if (!selected.size) return { manager: this, tasks: [] };
        const removed = this.#tasks.filter((task) => selected.has(task.id));
        const manager = new TaskManager(
            this.#tasks.filter((task) => !selected.has(task.id)),
            this.#categories
        );
        return { manager, tasks: removed };
    }

    clearCompleted() {
        return this.removeMany(this.#tasks.filter((task) => task.completed).map((task) => task.id));
    }

    #setCompletion(id, completed) {
        const current = this.#requireTask(id);
        if (current.completed === completed) {
            return { manager: this, task: current };
        }

        const timestamp = nextTimestamp(current);
        return this.#replace(
            Task.fromJSON(
                {
                    ...current.toJSON(),
                    completed,
                    completedAt: completed ? timestamp : null,
                    updatedAt: timestamp
                },
                this.#categories
            )
        );
    }
}
