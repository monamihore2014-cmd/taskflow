import { TaskManager } from "../models/task-manager.js";
import { StorageService } from "./storage-service.js";
import { validateSettings, validateCategories } from "../utils/data-validation.js";
import { ValidationError, validateCategoryName } from "../utils/validation.js";

const SETTINGS_FIELDS = Object.freeze([
    "userName", "theme", "weatherCity", "temperatureUnit",
    "showQuote", "showWeather", "defaultSort"
]);

// One instance per page. Storage commits must succeed before state is published.
export class AppState {
    #storage;
    #data;
    #manager;
    #recoveryError;
    #listeners = new Set();
    #publishing = false;
    #onListenerError;

    constructor(storage = new StorageService(), {
        onListenerError = (error) => console.error("TaskFlow state listener failed.", error)
    } = {}) {
        this.#storage = storage;
        this.#onListenerError = onListenerError;
        const { data, error } = storage.loadData();
        this.#data = data;
        this.#manager = new TaskManager(data.tasks, data.categories);
        this.#recoveryError = error;
    }

    get recoveryRequired() {
        return this.#recoveryError !== null;
    }

    get recoveryError() {
        return this.#recoveryError;
    }

    getTasks() {
        return this.#manager.getAll();
    }

    getTask(id) {
        return this.#manager.getById(id);
    }

    getCategories() {
        return this.#data.categories.map((category) => ({ ...category }));
    }

    getSettings() {
        return {
            ...this.#data.settings,
            defaultSort: { ...this.#data.settings.defaultSort }
        };
    }

    getSnapshot() {
        return {
            schemaVersion: this.#data.schemaVersion,
            tasks: this.#manager.toJSON(),
            categories: this.getCategories(),
            settings: this.getSettings()
        };
    }

    // Read the initial snapshot explicitly; subscribe to subsequent commits.
    subscribe(listener) {
        if (typeof listener !== "function") {
            throw new TypeError("A state listener must be a function.");
        }
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    }

    #assertWritable() {
        if (this.recoveryRequired) throw this.#recoveryError;
        if (this.#publishing) {
            throw new Error("State cannot be changed during a state notification.");
        }
    }

    #publish() {
        this.#publishing = true;
        try {
            for (const listener of [...this.#listeners]) {
                if (!this.#listeners.has(listener)) continue;
                try {
                    listener(this.getSnapshot());
                } catch (error) {
                    // The commit already succeeded; an observer cannot undo it.
                    try { this.#onListenerError(error); } catch { /* isolate reporter */ }
                }
            }
        } finally {
            this.#publishing = false;
        }
    }

    #commit(candidate, manager) {
        const saved = this.#storage.saveData(candidate);
        this.#data = saved;
        this.#manager = manager;
        this.#publish();
    }

    #changeTask(command) {
        this.#assertWritable();
        const { manager, task } = command(this.#manager);
        if (manager !== this.#manager) {
            this.#commit({ ...this.getSnapshot(), tasks: manager.toJSON() }, manager);
        }
        return task;
    }

    createTask(input) {
        return this.#changeTask((manager) => manager.create(input));
    }

    updateTask(id, changes) {
        return this.#changeTask((manager) => manager.update(id, changes));
    }

    deleteTask(id) {
        return this.#changeTask((manager) => manager.remove(id));
    }

    completeTask(id) {
        return this.#changeTask((manager) => manager.complete(id));
    }

    reopenTask(id) {
        return this.#changeTask((manager) => manager.reopen(id));
    }

    // Commit the entire batch once. Failure preserves the previous manager,
    // persisted snapshot and listener state; no partial updates are published.
    #changeTasks(command) {
        this.#assertWritable();
        const { manager, tasks } = command(this.#manager);
        if (manager !== this.#manager) {
            this.#commit({ ...this.getSnapshot(), tasks: manager.toJSON() }, manager);
        }
        return tasks;
    }

    completeTasks(ids) {
        return this.#changeTasks((manager) => manager.completeMany(ids));
    }

    deleteTasks(ids) {
        return this.#changeTasks((manager) => manager.removeMany(ids));
    }

    clearCompletedTasks() {
        return this.#changeTasks((manager) => manager.clearCompleted());
    }

    #requireCustomCategory(id) {
        const category = this.#data.categories.find((item) => item.id === id);
        if (!category) throw new ValidationError("categories", "Category not found.");
        if (category.isDefault) throw new ValidationError("categories", "Protected categories cannot be changed.");
        return category;
    }

    #uniqueCategoryName(value, exceptId = null) {
        const name = validateCategoryName(value);
        if (this.#data.categories.some((item) =>
            item.id !== exceptId && item.name.toLowerCase() === name.toLowerCase())) {
            throw new ValidationError("categories", "A category with this name already exists.");
        }
        return name;
    }

    #commitCategories(candidate, replacement = null) {
        const categories = validateCategories(candidate);
        const manager = this.#manager.withCategories(categories, replacement);
        this.#commit({ ...this.getSnapshot(), categories, tasks: manager.toJSON() }, manager);
    }

    createCategory(value) {
        this.#assertWritable();
        const name = this.#uniqueCategoryName(value);
        const category = { id: crypto.randomUUID(), name, isDefault: false };
        this.#commitCategories([...this.#data.categories, category]);
        return { ...category };
    }

    renameCategory(id, value) {
        this.#assertWritable();
        const current = this.#requireCustomCategory(id);
        const name = this.#uniqueCategoryName(value, id);
        if (name === current.name) return { category: { ...current }, updatedCount: 0 };
        const category = { ...current, name };
        const updatedCount = this.getTasks().filter((task) => task.category === current.name).length;
        this.#commitCategories(this.#data.categories.map((item) => item.id === id ? category : item),
            { from: current.name, to: name });
        return { category: { ...category }, updatedCount };
    }

    deleteCategory(id) {
        this.#assertWritable();
        const current = this.#requireCustomCategory(id);
        const reassignedCount = this.getTasks().filter((task) => task.category === current.name).length;
        this.#commitCategories(this.#data.categories.filter((item) => item.id !== id),
            { from: current.name, to: "Other" });
        return { category: { ...current }, reassignedCount };
    }

    updateSettings(changes) {
        this.#assertWritable();
        if (!changes || typeof changes !== "object" || Array.isArray(changes)) {
            throw new ValidationError("settings", "Invalid settings changes.");
        }

        for (const [field, value] of Object.entries(changes)) {
            if (!SETTINGS_FIELDS.includes(field) || value === undefined) {
                throw new ValidationError(field, "Unknown or invalid settings field.");
            }
        }

        // defaultSort, when supplied, must be a complete { field, direction }.
        const settings = validateSettings({ ...this.getSettings(), ...changes });
        if (JSON.stringify(settings) !== JSON.stringify(this.#data.settings)) {
            this.#commit({ ...this.getSnapshot(), settings }, this.#manager);
        }
        return this.getSettings();
    }
}