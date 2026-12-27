import test from "node:test";
import assert from "node:assert/strict";
import { StorageService } from "../js/services/storage-service.js";
import { AppState } from "../js/services/app-state.js";
import { TASKS_VIEW_KEY, STORAGE_KEY } from "../js/utils/constants.js";
import { normalizeTaskQuery, createTaskQuery } from "../js/utils/task-query.js";
import { debounce } from "../js/utils/debounce.js";

function memory() {
    const records = new Map();
    return {
        getItem: (key) => records.get(key) ?? null,
        setItem: (key, value) => records.set(key, value),
        removeItem: (key) => records.delete(key)
    };
}
const defaults = { field: "priority", direction: "desc" };
const query = {
    ...createTaskQuery(defaults),
    search: "review",
    status: "overdue",
    category: "Work"
};
const input = { title: "A task from the audit", category: "Work" };

test("FR-24 query starts from saved default sort if no session state exists", () => {
    assert.deepEqual(
        new StorageService(memory(), memory()).readTasksView(defaults),
        createTaskQuery(defaults)
    );
});
test("FR-24 query restores after a new service instance", () => {
    const local = memory(),
        session = memory();
    assert.equal(new StorageService(local, session).saveTasksView(query, defaults), true);
    assert.deepEqual(new StorageService(local, session).readTasksView(defaults), query);
    assert.equal(local.getItem(STORAGE_KEY), null);
});
test("FR-24 malformed session storage does not crash", () => {
    const session = memory();
    session.setItem(TASKS_VIEW_KEY, "{broken");
    assert.deepEqual(
        new StorageService(memory(), session).readTasksView(defaults),
        createTaskQuery(defaults)
    );
});
test("FR-24 invalid fields are normalized independently", () => {
    const normalized = normalizeTaskQuery(
        {
            search: 99,
            status: "bad",
            category: [],
            priority: null,
            sortBy: "bad",
            direction: "asc"
        },
        defaults
    );
    assert.deepEqual(normalized, { ...createTaskQuery(defaults), direction: "asc" });
});
test("FR-24 session write failure does not affect primary data", () => {
    const local = memory();
    const storage = new StorageService(local, {
        setItem() {
            throw new Error("quota");
        }
    });
    assert.equal(storage.saveTasksView(query, defaults), false);
    assert.equal(local.getItem(STORAGE_KEY), null);
});
test("FR-23 clearing filters persists restored defaults", () => {
    const storage = new StorageService(memory(), memory());
    storage.saveTasksView(query, defaults);
    storage.saveTasksView(createTaskQuery(defaults), defaults);
    assert.deepEqual(storage.readTasksView(defaults), createTaskQuery(defaults));
});
test("FR-17 debounce invokes only the final search", async () => {
    const calls = [];
    const render = debounce((value) => calls.push(value), 10);
    render("a");
    render("ab");
    render("abc");
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.deepEqual(calls, ["abc"]);
});
test("debounce cancellation prevents stale search after clearing", async () => {
    let count = 0;
    const render = debounce(() => count++, 10);
    render();
    render.cancel();
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(count, 0);
});
test("a stale tab cannot overwrite another tab's newly created task", () => {
    const local = memory();
    const first = new AppState(new StorageService(local));
    const second = new AppState(new StorageService(local));
    first.createTask(input);
    assert.throws(() => second.createTask({ ...input, title: "Stale task" }), {
        code: "STALE_DATA"
    });
    assert.equal(second.getTasks().length, 0);
    assert.equal(new AppState(new StorageService(local)).getTasks().length, 1);
});
test("a cleared primary record cannot be recreated by stale state", () => {
    const local = memory();
    const state = new AppState(new StorageService(local));
    state.createTask(input);
    local.removeItem(STORAGE_KEY);
    assert.throws(() => state.updateSettings({ theme: "dark" }), { code: "STALE_DATA" });
    assert.equal(local.getItem(STORAGE_KEY), null);
});
test("refreshing a stale tab permits changes against the latest snapshot", () => {
    const local = memory();
    new AppState(new StorageService(local)).createTask(input);
    const refreshed = new AppState(new StorageService(local));
    refreshed.updateSettings({ theme: "dark" });
    assert.equal(refreshed.getTasks().length, 1);
    assert.equal(refreshed.getSettings().theme, "dark");
});

test("Section 8 wrong extension and empty file are rejected before reading", async () => {
    const { validateBackupFile } = await import("../js/utils/data-management.js");
    assert.throws(() => validateBackupFile({ name: "backup.txt", size: 200 }), /JSON backup file/);
    assert.throws(() => validateBackupFile({ name: "backup.json", size: 0 }), /non-empty/);
    assert.doesNotThrow(() => validateBackupFile({ name: "backup.JSON", size: 200 }));
});
test("Section 8 oversized backup is rejected before reading", async () => {
    const { validateBackupFile, MAX_BACKUP_BYTES } = await import("../js/utils/data-management.js");
    assert.throws(
        () => validateBackupFile({ name: "backup.json", size: MAX_BACKUP_BYTES + 1 }),
        /5 MB/
    );
});

test("Section 8 query handles 200 tasks and preserves the source records", async () => {
    const { queryTasks } = await import("../js/utils/task-query.js");
    const { Task } = await import("../js/models/task.js");
    const { createDefaultData } = await import("../js/utils/constants.js");
    const categories = createDefaultData().categories;
    const timestamp = "2026-01-01T00:00:00.000Z";
    const tasks = Array.from({ length: 200 }, (_, i) =>
        Task.fromJSON(
            {
                id: String(i),
                title: "Task " + String(i).padStart(3, "0"),
                description: "",
                category: i % 2 ? "Work" : "Study",
                priority: "Medium",
                dueDate: null,
                completed: false,
                completedAt: null,
                createdAt: timestamp,
                updatedAt: timestamp
            },
            categories
        )
    );
    const result = queryTasks(tasks, { category: "Work", sortBy: "title", direction: "desc" });
    assert.equal(result.length, 100);
    assert.equal(result[0].title, "Task 199");
    assert.equal(tasks[0].title, "Task 000");
});
