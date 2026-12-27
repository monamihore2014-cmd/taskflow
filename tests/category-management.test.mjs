import test from "node:test";
import assert from "node:assert/strict";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import { createDefaultData, STORAGE_KEY } from "../js/utils/constants.js";
import { validateCategoryName, ValidationError } from "../js/utils/validation.js";
import { validateAppData } from "../js/utils/data-validation.js";
import { categoryDeletionPreview, confirmCategoryDeletion } from "../js/ui/category-settings.js";
import { validateTaskForm } from "../js/ui/task-form.js";
import { queryTasks } from "../js/utils/task-query.js";
import { getDashboardStats } from "../js/utils/dashboard-stats.js";
import { groupUpcomingTasks } from "../js/utils/upcoming-groups.js";
import { categoryBadgeClass } from "../js/ui/task-renderer.js";

function setup(initial = null) {
    let raw = initial;
    let writes = 0;
    let fail = false;
    const storage = new StorageService({
        getItem(key) {
            assert.equal(key, STORAGE_KEY);
            return raw;
        },
        setItem(key, value) {
            assert.equal(key, STORAGE_KEY);
            if (fail) throw new Error("quota");
            raw = value;
            writes++;
        }
    });
    const state = new AppState(storage);
    const notifications = [];
    state.subscribe((snapshot) => {
        assert.deepEqual(storage.readData(), snapshot);
        notifications.push(snapshot);
    });
    return {
        state,
        storage,
        notifications,
        get raw() {
            return raw;
        },
        get writes() {
            return writes;
        },
        failWrites() {
            fail = true;
        }
    };
}
function task(state, category, title = "Plan a project") {
    return state.createTask({
        title,
        category,
        priority: "High",
        dueDate: "2026-12-26",
        description: "Example"
    });
}
function unchanged(f, command, pattern) {
    const before = f.state.getSnapshot(),
        raw = f.raw,
        writes = f.writes,
        count = f.notifications.length;
    assert.throws(command, pattern);
    assert.deepEqual(f.state.getSnapshot(), before);
    assert.equal(f.raw, raw);
    assert.equal(f.writes, writes);
    assert.equal(f.notifications.length, count);
}

test("default catalog has exactly five protected categories", () => {
    const { state } = setup();
    assert.deepEqual(state.getCategories(), createDefaultData().categories);
});
test("trim category names and permit both length boundaries", () => {
    assert.equal(validateCategoryName("  AB  "), "AB");
    assert.equal(validateCategoryName(" A".repeat(15).trim() + "B").length, 30);
});
for (const [label, value] of [
    ["empty", ""],
    ["whitespace", "  "],
    ["too short", "A"],
    ["too long", "A".repeat(31)],
    ["nontext", 44],
    ["null", null]
]) {
    test("reject " + label + " name without changing state", () => {
        const f = setup();
        unchanged(f, () => f.state.createCategory(value), ValidationError);
    });
}
test("add custom category with generated stable ID, trimmed name and one commit", () => {
    const f = setup();
    const category = f.state.createCategory("  Projects  ");
    assert.equal(category.name, "Projects");
    assert.equal(category.isDefault, false);
    assert.match(category.id, /^[a-f0-9-]{36}$/);
    assert.equal(f.writes, 2);
    assert.equal(f.notifications.length, 1);
    assert.deepEqual(f.storage.readData().categories.at(-1), category);
    assert.deepEqual(new AppState(f.storage).getCategories(), f.state.getCategories());
});
test("reject default name duplicates regardless of case and whitespace", () => {
    const f = setup();
    unchanged(f, () => f.state.createCategory("  wOrK "), /already exists/);
});
test("reject duplicate custom names regardless of case and whitespace", () => {
    const f = setup();
    f.state.createCategory("Projects");
    unchanged(f, () => f.state.createCategory(" pRoJeCtS "), /already exists/);
});
test("custom categories with distinct names get distinct IDs", () => {
    const { state } = setup();
    assert.notEqual(state.createCategory("Projects").id, state.createCategory("Travel").id);
});
test("returned category objects cannot mutate live state", () => {
    const { state } = setup();
    const category = state.createCategory("Projects");
    category.name = "Changed";
    state.getCategories().at(-1).name = "Changed again";
    assert.equal(state.getCategories().at(-1).name, "Projects");
});
for (const id of ["work", "study", "personal", "health", "other"]) {
    test("protected " + id + " cannot be renamed or deleted", () => {
        const f = setup();
        unchanged(f, () => f.state.renameCategory(id, "Renamed"), /Protected/);
        unchanged(f, () => f.state.deleteCategory(id), /Protected/);
    });
}
test("unknown category IDs are rejected", () => {
    const f = setup();
    unchanged(f, () => f.state.renameCategory("missing", "Projects"), /not found/);
    unchanged(f, () => f.state.deleteCategory("missing"), /not found/);
});
test("rename preserves ID and order, updates active and completed task names atomically", () => {
    const f = setup(),
        { state } = f;
    const cat = state.createCategory("Projects");
    const active = task(state, cat.name);
    const done = state.completeTask(task(state, cat.name, "Completed project").id);
    const unrelated = task(state, "Work", "Unrelated task");
    const writes = f.writes,
        count = f.notifications.length;
    const result = state.renameCategory(cat.id, "  Portfolio  ");
    assert.deepEqual(result, { category: { ...cat, name: "Portfolio" }, updatedCount: 2 });
    assert.equal(state.getCategories().at(-1).id, cat.id);
    for (const old of [active, done]) {
        const updated = state.getTask(old.id);
        assert.equal(updated.category, "Portfolio");
        assert.ok(updated.updatedAt >= old.updatedAt);
        assert.deepEqual(updated.toJSON(), {
            ...old.toJSON(),
            category: "Portfolio",
            updatedAt: updated.updatedAt
        });
        assert.equal(old.category, "Projects");
    }
    assert.deepEqual(state.getTask(unrelated.id).toJSON(), unrelated.toJSON());
    assert.equal(f.writes, writes + 1);
    assert.equal(f.notifications.length, count + 1);
    assert.deepEqual(new AppState(f.storage).getSnapshot(), state.getSnapshot());
});
test("case-only rename changes task names without duplicating the category", () => {
    const { state } = setup();
    const cat = state.createCategory("Projects");
    const old = task(state, cat.name);
    const result = state.renameCategory(cat.id, "PROJECTS");
    assert.equal(result.updatedCount, 1);
    assert.equal(state.getTask(old.id).category, "PROJECTS");
    assert.equal(state.getCategories().length, 6);
});
test("trimmed identical rename is a no-op with no write or notification", () => {
    const f = setup();
    const cat = f.state.createCategory("Projects");
    const writes = f.writes,
        count = f.notifications.length;
    assert.equal(f.state.renameCategory(cat.id, " Projects ").updatedCount, 0);
    assert.equal(f.writes, writes);
    assert.equal(f.notifications.length, count);
});
test("rename rejects invalid and duplicate names without mutation", () => {
    const f = setup();
    const cat = f.state.createCategory("Projects");
    f.state.createCategory("Travel");
    task(f.state, cat.name);
    for (const name of ["", "A", "WORK", "travel", "A".repeat(31)]) {
        unchanged(f, () => f.state.renameCategory(cat.id, name), ValidationError);
    }
});
test("delete reassigns active and completed tasks to Other in one commit", () => {
    const f = setup(),
        { state } = f;
    const cat = state.createCategory("Projects");
    const active = task(state, cat.name);
    const done = state.completeTask(task(state, cat.name, "Completed project").id);
    const other = task(state, "Other", "Already Other");
    state.updateSettings({ userName: "Monami", theme: "dark" });
    const preferences = state.getSettings(),
        writes = f.writes,
        count = f.notifications.length;
    assert.deepEqual(state.deleteCategory(cat.id), { category: cat, reassignedCount: 2 });
    assert.equal(state.getTasks().length, 3);
    assert.equal(state.getCategories().length, 5);
    for (const old of [active, done]) {
        const updated = state.getTask(old.id);
        assert.ok(updated.updatedAt >= old.updatedAt);
        assert.deepEqual(updated.toJSON(), {
            ...old.toJSON(),
            category: "Other",
            updatedAt: updated.updatedAt
        });
    }
    assert.deepEqual(state.getTask(other.id).toJSON(), other.toJSON());
    assert.deepEqual(state.getSettings(), preferences);
    assert.equal(f.writes, writes + 1);
    assert.equal(f.notifications.length, count + 1);
    assert.deepEqual(new AppState(f.storage).getSnapshot(), state.getSnapshot());
});
test("delete empty category changes only the catalog", () => {
    const { state } = setup();
    const cat = state.createCategory("Projects");
    const existing = task(state, "Other");
    assert.equal(state.deleteCategory(cat.id).reassignedCount, 0);
    assert.deepEqual(state.getTask(existing.id).toJSON(), existing.toJSON());
});
test("migrations keep future timestamps non-decreasing even if clock moves backward", () => {
    const original = setup();
    const cat = original.state.createCategory("Projects");
    const saved = task(original.state, cat.name);
    const snapshot = original.state.getSnapshot();
    snapshot.tasks[0].updatedAt = "2099-01-01T00:00:00.000Z";
    const { state } = setup(JSON.stringify(snapshot));
    state.renameCategory(cat.id, "Portfolio");
    state.deleteCategory(cat.id);
    assert.equal(state.getTask(saved.id).updatedAt, snapshot.tasks[0].updatedAt);
});
for (const operation of ["create", "rename", "delete"]) {
    test(operation + " storage failure preserves all tasks, categories and notifications", () => {
        const f = setup();
        const cat = f.state.createCategory("Projects");
        task(f.state, cat.name);
        f.failWrites();
        unchanged(
            f,
            () =>
                operation === "create"
                    ? f.state.createCategory("Another")
                    : operation === "rename"
                      ? f.state.renameCategory(cat.id, "Another")
                      : f.state.deleteCategory(cat.id),
            { code: "WRITE_FAILED" }
        );
    });
}
test("recovery prevents all category mutations without overwriting corrupted storage", () => {
    const f = setup("{broken");
    assert.equal(f.state.recoveryRequired, true);
    for (const command of [
        () => f.state.createCategory("Projects"),
        () => f.state.renameCategory("work", "New"),
        () => f.state.deleteCategory("work")
    ]) {
        unchanged(f, command, { code: "CORRUPT_JSON" });
    }
});
test("state listeners cannot start nested category mutations", () => {
    const { state } = setup();
    let blocked = false;
    state.subscribe(() => {
        assert.throws(() => state.createCategory("Nested"), /notification/);
        blocked = true;
    });
    state.createCategory("Projects");
    assert.ok(blocked);
    assert.equal(state.getCategories().length, 6);
});
test("existing schema rejects untrimmed stored names and dangling task categories", () => {
    const { state } = setup();
    const cat = state.createCategory("Projects");
    task(state, cat.name);
    const snapshot = state.getSnapshot();
    snapshot.categories.at(-1).name = " Projects ";
    assert.throws(() => validateAppData(snapshot), ValidationError);
    snapshot.categories.pop();
    assert.throws(() => validateAppData(snapshot), ValidationError);
});
test("task creation and edit use the new category catalog immediately", () => {
    const { state } = setup();
    const cat = state.createCategory("Projects");
    const existing = task(state, "Study");
    assert.equal(state.updateTask(existing.id, { category: cat.name }).category, cat.name);
    state.renameCategory(cat.id, "Portfolio");
    assert.throws(() => task(state, cat.name), ValidationError);
    assert.equal(task(state, "Portfolio").category, "Portfolio");
    state.deleteCategory(cat.id);
    assert.throws(() => state.updateTask(existing.id, { category: "Portfolio" }), ValidationError);
    assert.equal(state.updateTask(existing.id, { category: "Work" }).category, "Work");
});
test("task form validation uses current categories after add, rename and delete", () => {
    const { state } = setup();
    const cat = state.createCategory("Projects");
    const input = {
        title: "Review project",
        category: "Projects",
        priority: "Medium",
        dueDate: "",
        description: ""
    };
    assert.deepEqual(validateTaskForm(input, state.getCategories()).errors, {});
    state.renameCategory(cat.id, "Portfolio");
    assert.ok(validateTaskForm(input, state.getCategories()).errors.category);
    assert.deepEqual(
        validateTaskForm({ ...input, category: "Portfolio" }, state.getCategories()).errors,
        {}
    );
    state.deleteCategory(cat.id);
    assert.ok(
        validateTaskForm({ ...input, category: "Portfolio" }, state.getCategories()).errors.category
    );
});
test("Tasks, Dashboard and Upcoming projections reflect renamed and reassigned categories", () => {
    const { state } = setup();
    const cat = state.createCategory("Projects");
    const item = task(state, cat.name);
    const now = new Date(2026, 11, 26, 12);
    for (const [action, expected] of [
        [() => state.renameCategory(cat.id, "Portfolio"), "Portfolio"],
        [() => state.deleteCategory(cat.id), "Other"]
    ]) {
        action();
        const tasks = state.getTasks();
        assert.equal(queryTasks(tasks, { category: expected })[0].id, item.id);
        assert.equal(queryTasks(tasks, { category: "Projects" }).length, 0);
        assert.equal(
            getDashboardStats(tasks, state.getCategories(), now).categories.find(
                (c) => c.label === expected
            ).count,
            1
        );
        assert.equal(groupUpcomingTasks(tasks, now).groups.today[0].category, expected);
        assert.equal(
            categoryBadgeClass(expected),
            expected === "Other" ? "tf-category-other" : "tf-category-custom"
        );
    }
});
test("category deletion preview includes every affected task and is read-only", () => {
    const f = setup();
    const cat = f.state.createCategory("Projects");
    const active = task(f.state, cat.name);
    const completed = f.state.completeTask(task(f.state, cat.name).id);
    task(f.state, "Other");
    const writes = f.writes;
    const preview = categoryDeletionPreview(f.state, cat.id);
    assert.deepEqual(preview.taskIds, [active.id, completed.id].sort());
    assert.equal(f.writes, writes);
    assert.equal(confirmCategoryDeletion(f.state, preview).reassignedCount, 2);
});
test("confirmation rejects stale task assignments or renamed category", () => {
    const f = setup(),
        cat = f.state.createCategory("Projects");
    let preview = categoryDeletionPreview(f.state, cat.id);
    const item = task(f.state, cat.name);
    unchanged(f, () => confirmCategoryDeletion(f.state, preview), /changed/);
    preview = categoryDeletionPreview(f.state, cat.id);
    f.state.updateTask(item.id, { category: "Other" });
    unchanged(f, () => confirmCategoryDeletion(f.state, preview), /changed/);
    preview = categoryDeletionPreview(f.state, cat.id);
    f.state.renameCategory(cat.id, "Portfolio");
    unchanged(f, () => confirmCategoryDeletion(f.state, preview), /changed/);
});
test("confirmation cannot target protected, missing or already deleted category", () => {
    const { state } = setup(),
        cat = state.createCategory("Projects");
    assert.throws(() => categoryDeletionPreview(state, "other"), /not found/);
    const preview = categoryDeletionPreview(state, cat.id);
    confirmCategoryDeletion(state, preview);
    assert.throws(() => confirmCategoryDeletion(state, preview), /not found/);
});
