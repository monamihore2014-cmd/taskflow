import { createDefaultData } from "./constants.js";
import { validateAppData } from "./data-validation.js";
import { ValidationError } from "./validation.js";
import { localDateKey } from "./dates.js";

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export const RESET_CONFIRMATION = "RESET";

export function validateBackupFile(file) {
    if (!file || typeof file.name !== "string" || !/\.json$/i.test(file.name)) {
        throw new ValidationError("backup", "Choose a JSON backup file (.json).");
    }
    if (!Number.isFinite(file.size) || file.size <= 0) {
        throw new ValidationError("backup", "Choose a non-empty TaskFlow JSON backup.");
    }
    if (file.size > MAX_BACKUP_BYTES) {
        throw new ValidationError("backup", "The backup exceeds the 5 MB import limit.");
    }
}

export function parseBackup(text) {
    if (typeof text !== "string" || !text.trim()) {
        throw new ValidationError("backup", "Choose a non-empty TaskFlow JSON backup.");
    }
    if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES) {
        throw new ValidationError("backup", "The backup exceeds the 5 MB import limit.");
    }
    let data;
    try {
        data = JSON.parse(text.replace(/^\uFEFF/, ""));
    } catch {
        throw new ValidationError("backup", "The file is not valid JSON.");
    }
    return validateAppData(data);
}

export function serializeBackup(data) {
    return JSON.stringify(validateAppData(data), null, 2) + "\n";
}

export function backupSummary(data) {
    return {
        tasks: data.tasks.length,
        completed: data.tasks.filter((task) => task.completed).length,
        categories: data.categories.length,
        customCategories: data.categories.filter((category) => !category.isDefault).length
    };
}

function freshId(used, reserved, generateId) {
    // Bound retries even if a custom ID generator is defective.
    for (let n = 0; n < 100; n++) {
        const id = generateId();
        if (
            typeof id === "string" &&
            id.trim() &&
            id === id.trim() &&
            !used.has(id) &&
            !reserved.has(id)
        )
            return id;
    }
    throw new ValidationError("id", "Could not allocate a unique import ID.");
}

// Both inputs independently satisfy the schema. Reconcile by category NAME,
// not ID; a category ID collision with a different name gets a fresh ID.
export function buildImport(
    currentData,
    importedData,
    { mode = "merge", useImportedSettings = false, generateId = () => crypto.randomUUID() } = {}
) {
    if (!["merge", "replace"].includes(mode) || typeof useImportedSettings !== "boolean") {
        throw new ValidationError("backup", "Choose a valid import mode.");
    }
    const current = validateAppData(currentData);
    const imported = validateAppData(importedData);
    if (mode === "replace") {
        return {
            data: imported,
            categoryMatches: 0,
            categoryIdCollisions: 0,
            taskIdCollisions: 0,
            addedCategories: imported.categories.filter((cat) => !cat.isDefault).length
        };
    }

    const categories = current.categories.map((cat) => ({ ...cat }));
    const byName = new Map(categories.map((cat) => [cat.name.toLowerCase(), cat]));
    const categoryIds = new Set(categories.map((cat) => cat.id));
    const reservedCategories = new Set(imported.categories.map((cat) => cat.id));
    const nameMap = new Map();
    let categoryMatches = 0,
        categoryIdCollisions = 0,
        addedCategories = 0;

    for (const entry of imported.categories) {
        const normalized = entry.name.toLowerCase();
        const match = byName.get(normalized);
        if (match) {
            nameMap.set(entry.name, match.name);
            if (!entry.isDefault) categoryMatches++;
            continue;
        }
        const category = { ...entry };
        if (categoryIds.has(category.id)) {
            category.id = freshId(categoryIds, reservedCategories, generateId);
            categoryIdCollisions++;
        }
        categoryIds.add(category.id);
        byName.set(normalized, category);
        categories.push(category);
        nameMap.set(entry.name, category.name);
        addedCategories++;
    }

    const tasks = current.tasks.map((task) => ({ ...task }));
    const taskIds = new Set(tasks.map((task) => task.id));
    const reservedTasks = new Set(imported.tasks.map((task) => task.id));
    let taskIdCollisions = 0;
    for (const record of imported.tasks) {
        const task = { ...record, category: nameMap.get(record.category) };
        if (taskIds.has(task.id)) {
            task.id = freshId(taskIds, reservedTasks, generateId);
            taskIdCollisions++;
        }
        taskIds.add(task.id);
        tasks.push(task);
    }

    return {
        data: validateAppData({
            ...current,
            categories,
            tasks,
            settings: useImportedSettings ? imported.settings : current.settings
        }),
        categoryMatches,
        categoryIdCollisions,
        taskIdCollisions,
        addedCategories
    };
}

// Fresh relative dates and realistic demo tasks. Sample data is always merged,
// never replaces user records, and does not change preferences.
export function createSampleData(now = new Date(), generateId = () => crypto.randomUUID()) {
    const data = createDefaultData();
    function date(offset) {
        const day = new Date(now);
        day.setDate(day.getDate() + offset);
        return localDateKey(day);
    }
    const createdAt = new Date(now.getTime() - 7 * 86400000).toISOString();
    const updatedAt = now.toISOString();
    const examples = [
        ["Finish project presentation", "Work", "High", -2, false],
        ["Review JavaScript notes", "Study", "High", 0, false],
        ["Book health checkup", "Health", "Medium", 1, false],
        ["Plan weekly groceries", "Personal", "Low", 3, false],
        ["Organize course resources", "Study", "Medium", 10, false],
        ["Sort digital files", "Other", "Low", null, false],
        ["Review project requirements", "Work", "High", -4, true],
        ["Create project folders", "Work", "Medium", -4, true],
        ["Read project brief", "Study", "Medium", -3, true],
        ["Take a morning walk", "Health", "Low", -3, true],
        ["Update personal planner", "Personal", "Low", -1, true],
        ["Organize study notes", "Study", "Medium", -1, true]
    ];
    data.tasks = examples.map(([title, category, priority, offset, completed]) => ({
        id: generateId(),
        title,
        description: "Sample task",
        category,
        priority,
        dueDate: offset === null ? null : date(offset),
        completed,
        completedAt: completed ? updatedAt : null,
        createdAt,
        updatedAt: completed ? updatedAt : createdAt
    }));
    return validateAppData(data);
}
