import test from "node:test";
import assert from "node:assert/strict";
import { Task } from "../js/models/task.js";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import { createDefaultData } from "../js/utils/constants.js";
import {
    createTaskQuery,
    dashboardTaskQuery,
    isDefaultTaskQuery,
    normalizeTaskQuery,
    queryTasks
} from "../js/utils/task-query.js";

const categories = [
    ...createDefaultData().categories,
    { id: "custom", name: "all", isDefault: false }
];
function task(id, title, description, category, priority, dueDate, day, completed = false) {
    const timestamp = "2020-01-" + String(day).padStart(2, "0") + "T00:00:00.000Z";
    return Task.fromJSON(
        {
            id,
            title,
            description,
            category,
            priority,
            dueDate,
            completed,
            createdAt: timestamp,
            updatedAt: timestamp,
            completedAt: completed ? timestamp : null
        },
        categories
    );
}
const tasks = Object.freeze([
    task("a", "Write report", "Quarterly review", "Work", "High", "2000-01-02", 4),
    task("b", "Study notes", "Review DATABASE", "Study", "Medium", "2099-01-01", 1),
    task("c", "Archive report", "", "Work", "Low", "2000-01-01", 2, true),
    task("d", "Read database guide", "", "all", "High", null, 3),
    task("e", "Buy groceries", "", "Personal", "Low", null, 5)
]);
const ids = (result) => result.map((item) => item.id);
const run = (query) => ids(queryTasks(tasks, query));

test("creates query from persisted sort preferences", () => {
    assert.deepEqual(createTaskQuery({ field: "title", direction: "desc" }), {
        search: "",
        status: "all",
        category: "",
        priority: "all",
        sortBy: "title",
        direction: "desc"
    });
});
test("missing and invalid defaults fall back to due date ascending", () => {
    for (const value of [undefined, null, {}, { field: "bad", direction: "bad" }]) {
        assert.deepEqual(
            createTaskQuery(value),
            createTaskQuery({ field: "dueDate", direction: "asc" })
        );
    }
});
test("search matches title case-insensitively", () => {
    assert.deepEqual(run({ search: "REPORT" }), ["c", "a"]);
});
test("search matches description and title with surrounding whitespace", () => {
    assert.deepEqual(run({ search: "  database  " }), ["b", "d"]);
});
test("blank search returns all tasks", () => {
    assert.deepEqual(run({ search: "   " }), ["c", "a", "b", "d", "e"]);
});
test("active status includes overdue and excludes completed tasks", () => {
    assert.deepEqual(run({ status: "active" }), ["a", "b", "d", "e"]);
});
test("completed status includes completed tasks with past due dates", () => {
    assert.deepEqual(run({ status: "completed" }), ["c"]);
});
test("overdue status only includes incomplete past-due tasks", () => {
    assert.deepEqual(run({ status: "overdue" }), ["a"]);
});
test("status all includes each supported status", () => {
    assert.deepEqual(run({ status: "all" }), ["c", "a", "b", "d", "e"]);
});
test("category filter handles default and custom categories", () => {
    assert.deepEqual(run({ category: "Work" }), ["c", "a"]);
    assert.deepEqual(run({ category: "all" }), ["d"]);
    assert.deepEqual(run({ category: "" }), ["c", "a", "b", "d", "e"]);
});
test("priority filters use the domain values", () => {
    assert.deepEqual(run({ priority: "High" }), ["a", "d"]);
    assert.deepEqual(run({ priority: "Medium" }), ["b"]);
    assert.deepEqual(run({ priority: "Low" }), ["c", "e"]);
});
test("search, status, category, priority and sorting combine", () => {
    assert.deepEqual(
        run({
            search: "review",
            status: "overdue",
            category: "Work",
            priority: "High",
            sortBy: "title",
            direction: "desc"
        }),
        ["a"]
    );
    assert.deepEqual(
        run({ search: "review", status: "overdue", category: "Work", priority: "Low" }),
        []
    );
});
test("no matching tasks returns an empty result", () => {
    assert.deepEqual(run({ search: "unmatched" }), []);
    assert.deepEqual(queryTasks([], createTaskQuery()), []);
});
test("due date sorts ascending with undated tasks last", () => {
    assert.deepEqual(run({ sortBy: "dueDate", direction: "asc" }), ["c", "a", "b", "d", "e"]);
});
test("due date sorts descending with undated tasks still last", () => {
    assert.deepEqual(run({ sortBy: "dueDate", direction: "desc" }), ["b", "a", "c", "d", "e"]);
});
test("priority sorts low to high or high to low according to direction", () => {
    assert.deepEqual(run({ sortBy: "priority", direction: "asc" }), ["c", "e", "b", "a", "d"]);
    assert.deepEqual(run({ sortBy: "priority", direction: "desc" }), ["a", "d", "b", "c", "e"]);
});
test("creation date sorts in both directions", () => {
    assert.deepEqual(run({ sortBy: "createdAt", direction: "asc" }), ["b", "c", "d", "a", "e"]);
    assert.deepEqual(run({ sortBy: "createdAt", direction: "desc" }), ["e", "a", "d", "c", "b"]);
});
test("title sorts alphabetically in both directions", () => {
    assert.deepEqual(run({ sortBy: "title", direction: "asc" }), ["c", "e", "d", "b", "a"]);
    assert.deepEqual(run({ sortBy: "title", direction: "desc" }), ["a", "b", "d", "e", "c"]);
});
test("equal values retain input order, including case-insensitive titles", () => {
    const same = task("f", "WRITE REPORT", "", "Work", "High", null, 1);
    const pair = [same, tasks[0]];
    assert.deepEqual(ids(queryTasks(pair, { sortBy: "title", direction: "desc" })), ["f", "a"]);
});
test("invalid sort fields and directions fall back safely", () => {
    assert.deepEqual(run({ sortBy: "constructor", direction: "bad" }), ["c", "a", "b", "d", "e"]);
});
test("query operations do not mutate source tasks, their order or query", () => {
    const snapshots = tasks.map((item) => item.toJSON());
    const query = Object.freeze({ sortBy: "title", direction: "desc" });
    assert.notEqual(queryTasks(tasks, query), tasks);
    assert.deepEqual(
        tasks.map((item) => item.toJSON()),
        snapshots
    );
    assert.deepEqual(ids(tasks), ["a", "b", "c", "d", "e"]);
});
test("clear filters restores the saved sorting preference and resets all filters", () => {
    const defaults = { field: "priority", direction: "desc" };
    const reset = createTaskQuery(defaults);
    assert.equal(isDefaultTaskQuery(reset, defaults), true);
    for (const changes of [
        { search: " " },
        { status: "active" },
        { category: "Work" },
        { priority: "High" },
        { sortBy: "title" },
        { direction: "asc" }
    ])
        assert.equal(isDefaultTaskQuery({ ...reset, ...changes }, defaults), false);
});
test("AppState queries reflect successful task changes without modifying preferences", () => {
    const values = new Map();
    const storage = new StorageService({
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value)
    });
    const state = new AppState(storage);
    state.updateSettings({ defaultSort: { field: "priority", direction: "desc" } });
    const first = state.createTask({ title: "Write report", category: "Work", priority: "High" });
    state.createTask({ title: "Review notes", category: "Study", priority: "Low" });
    const query = { ...createTaskQuery(state.getSettings().defaultSort), status: "active" };
    assert.equal(queryTasks(state.getTasks(), query)[0].id, first.id);
    state.completeTask(first.id);
    assert.equal(queryTasks(state.getTasks(), query).length, 1);
    state.reopenTask(first.id);
    assert.equal(queryTasks(state.getTasks(), query).length, 2);
    assert.deepEqual(state.getSettings().defaultSort, { field: "priority", direction: "desc" });
});

test("Due today filter uses the local calendar day, excludes completed tasks, and combines with filters", () => {
    const now = new Date(2026, 11, 27, 23, 45);
    const fixture = [
        task("today", "Today work", "", "Work", "High", "2026-12-27", 1),
        task("study", "Today study", "", "Study", "Low", "2026-12-27", 1),
        task("done", "Done today", "", "Work", "High", "2026-12-27", 1, true),
        task("past", "Overdue", "", "Work", "High", "2026-12-26", 1),
        task("future", "Tomorrow", "", "Work", "High", "2026-12-28", 1),
        task("undated", "Undated", "", "Work", "High", null, 1)
    ];
    assert.deepEqual(ids(queryTasks(fixture, { status: "today" }, now)), ["today", "study"]);
    assert.deepEqual(
        ids(queryTasks(fixture, { status: "today", category: "Work", priority: "High" }, now)),
        ["today"]
    );
    assert.deepEqual(ids(queryTasks(fixture, { status: "today" }, new Date(2026, 11, 28))), [
        "future"
    ]);
});

test("Dashboard links override stale filters, preserve saved sort and normalize for session restoration", () => {
    const defaults = { field: "title", direction: "desc" };
    for (const status of ["today", "completed"]) {
        const query = dashboardTaskQuery(new URLSearchParams("view=" + status), defaults);
        assert.deepEqual(query, { ...createTaskQuery(defaults), status });
        assert.deepEqual(normalizeTaskQuery(query, defaults), query);
    }
    assert.equal(dashboardTaskQuery(new URLSearchParams("view=other"), defaults), null);
    assert.equal(dashboardTaskQuery(new URLSearchParams(), defaults), null);
});
