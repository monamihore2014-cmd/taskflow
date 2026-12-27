import test from "node:test";
import assert from "node:assert/strict";
import { Task } from "../js/models/task.js";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import { createDefaultData } from "../js/utils/constants.js";
import { localDateKey } from "../js/utils/dates.js";
import {
    dashboardDateLabel,
    dashboardGreeting,
    getDashboardStats
} from "../js/utils/dashboard-stats.js";

const now = new Date(2026, 11, 26, 10);
const categories = [
    ...createDefaultData().categories,
    { id: "projects", name: "Projects", isDefault: false }
];
const timestamp = "2026-12-01T00:00:00.000Z";

function task(id, options = {}) {
    const { completedAt = null, ...fields } = options;
    return Task.fromJSON(
        {
            id,
            title: "Task " + id,
            description: "",
            category: "Work",
            priority: "Medium",
            dueDate: null,
            createdAt: timestamp,
            updatedAt: completedAt ?? timestamp,
            completed: completedAt !== null,
            completedAt,
            ...fields
        },
        categories
    );
}

const tasks = [
    task("overdue", { dueDate: "2026-12-25", priority: "High" }),
    task("today-low", { dueDate: "2026-12-26", priority: "Low", category: "Study" }),
    task("today-high", { dueDate: "2026-12-26", priority: "High", category: "Projects" }),
    task("tomorrow", { dueDate: "2026-12-27", category: "Personal" }),
    task("undated", { category: "Projects" }),
    task("past-complete", {
        dueDate: "2026-12-25",
        completedAt: "2026-12-25T12:00:00.000Z",
        category: "Health"
    }),
    task("today-complete", {
        dueDate: "2026-12-26",
        completedAt: "2026-12-26T01:00:00.000Z",
        category: "Work"
    })
];
const stats = (input = tasks, date = now) => getDashboardStats(input, categories, date);

test("empty dashboard has zero counts and zero percent, without division by zero", () => {
    const result = stats([]);
    for (const key of [
        "total",
        "active",
        "completed",
        "overdue",
        "dueToday",
        "completionPercent"
    ]) {
        assert.equal(result[key], 0);
    }
    assert.deepEqual(result.todayTasks, []);
    assert.deepEqual(result.recentTasks, []);
    assert.ok(result.priorities.every((item) => item.count === 0));
    assert.equal(result.categories.length, categories.length);
});
test("active includes all incomplete tasks, including overdue and undated", () => {
    const result = stats();
    assert.equal(result.total, 7);
    assert.equal(result.active, 5);
    assert.equal(result.completed, 2);
    assert.equal(result.active + result.completed, result.total);
    assert.equal(result.overdue, 1);
});
test("due today excludes completed and other dates", () => {
    const result = stats();
    assert.equal(result.dueToday, 2);
    assert.deepEqual(
        result.todayTasks.map((task) => task.id),
        ["today-high", "today-low"]
    );
});
test("completion percentage is rounded to the nearest whole percent", () => {
    assert.equal(stats().completionPercent, 29);
    assert.equal(stats(tasks.filter((task) => task.completed)).completionPercent, 100);
    assert.equal(stats(tasks.filter((task) => !task.completed)).completionPercent, 0);
});
test("priority distribution includes all tasks regardless of status", () => {
    assert.deepEqual(stats().priorities, [
        { label: "High", count: 2 },
        { label: "Medium", count: 4 },
        { label: "Low", count: 1 }
    ]);
});
test("category distribution uses configured categories including zero counts and custom categories", () => {
    assert.deepEqual(stats().categories, [
        { label: "Work", count: 2 },
        { label: "Study", count: 1 },
        { label: "Personal", count: 1 },
        { label: "Health", count: 1 },
        { label: "Other", count: 0 },
        { label: "Projects", count: 2 }
    ]);
});
test("every distribution adds up to total task count", () => {
    for (const distribution of [stats().priorities, stats().categories]) {
        assert.equal(
            distribution.reduce((sum, item) => sum + item.count, 0),
            tasks.length
        );
    }
});
test("recent list orders by completion timestamps rather than due dates", () => {
    assert.deepEqual(
        stats().recentTasks.map((task) => task.id),
        ["today-complete", "past-complete"]
    );
});
test("recent list caps at five, while completed count includes the entire collection", () => {
    const done = Array.from({ length: 7 }, (_, i) =>
        task("done-" + i, { completedAt: "2026-12-" + String(10 + i) + "T00:00:00.000Z" })
    );
    const result = stats(done);
    assert.equal(result.completed, 7);
    assert.deepEqual(
        result.recentTasks.map((task) => task.id),
        ["done-6", "done-5", "done-4", "done-3", "done-2"]
    );
});
test("calendar date rollover updates overdue and today counts without changing task records", () => {
    const result = stats(tasks, new Date(2026, 11, 27, 0, 1));
    assert.equal(result.todayKey, "2026-12-27");
    assert.equal(result.overdue, 3);
    assert.equal(result.dueToday, 1);
    assert.equal(result.todayTasks[0].id, "tomorrow");
});
test("local calendar comparison at midnight and year boundary", () => {
    const date = new Date(2027, 0, 1, 0, 1);
    const result = stats([task("new-year", { dueDate: "2027-01-01" })], date);
    assert.equal(result.todayKey, localDateKey(date));
    assert.equal(result.dueToday, 1);
});
test("dashboard projection does not reorder or mutate input tasks", () => {
    const frozen = Object.freeze([...tasks]);
    const before = frozen.map((task) => task.toJSON());
    stats(frozen);
    assert.deepEqual(
        frozen.map((task) => task.toJSON()),
        before
    );
});
test("equal priority tasks retain source order", () => {
    const input = [
        task("first", { dueDate: "2026-12-26" }),
        task("second", { dueDate: "2026-12-26" })
    ];
    assert.deepEqual(
        stats(input).todayTasks.map((task) => task.id),
        ["first", "second"]
    );
});
test("greetings use local time and trimmed name, with a generic fallback", () => {
    assert.equal(
        dashboardGreeting(" Monami ", new Date(2026, 11, 26, 11, 59)),
        "Good morning, Monami!"
    );
    assert.equal(
        dashboardGreeting("Monami", new Date(2026, 11, 26, 12)),
        "Good afternoon, Monami!"
    );
    assert.equal(dashboardGreeting("Monami", new Date(2026, 11, 26, 17)), "Good evening, Monami!");
    assert.equal(dashboardGreeting("  ", new Date(2026, 11, 26, 19)), "Good evening!");
});
test("dashboard local date formatter supports full and short weekday", () => {
    assert.equal(
        dashboardDateLabel(now),
        new Intl.DateTimeFormat(undefined, {
            weekday: "long",
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(now)
    );
    assert.equal(
        dashboardDateLabel(now, true),
        new Intl.DateTimeFormat(undefined, {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric"
        }).format(now)
    );
});

function setup() {
    const map = new Map();
    let fail = false;
    const storage = new StorageService({
        getItem: (key) => map.get(key) ?? null,
        setItem: (key, value) => {
            if (fail) throw new Error("quota");
            map.set(key, value);
        }
    });
    const state = new AppState(storage);
    return {
        state,
        storage,
        fail: () => {
            fail = true;
        }
    };
}
test("AppState completion and reopening update Dashboard projection immediately and persist", () => {
    const { state, storage } = setup();
    const item = state.createTask({
        title: "Finish assignment",
        category: "Study",
        dueDate: localDateKey(now)
    });
    const received = [];
    state.subscribe(() =>
        received.push(getDashboardStats(state.getTasks(), state.getCategories(), now))
    );
    state.completeTask(item.id);
    assert.equal(received[0].dueToday, 0);
    assert.equal(received[0].completed, 1);
    assert.equal(received[0].recentTasks[0].id, item.id);
    state.reopenTask(item.id);
    assert.equal(received[1].dueToday, 1);
    assert.equal(received[1].recentTasks.length, 0);
    assert.equal(new AppState(storage).getTask(item.id).completed, false);
});
test("failed completion keeps the previous statistics and emits no committed state", () => {
    const f = setup();
    const item = f.state.createTask({
        title: "Finish assignment",
        category: "Study",
        dueDate: localDateKey(now)
    });
    const before = getDashboardStats(f.state.getTasks(), f.state.getCategories(), now);
    let updates = 0;
    f.state.subscribe(() => updates++);
    f.fail();
    assert.throws(
        () => f.state.completeTask(item.id),
        (error) => error.code === "WRITE_FAILED"
    );
    assert.equal(updates, 0);
    assert.deepEqual(getDashboardStats(f.state.getTasks(), f.state.getCategories(), now), before);
});
test("bulk completion and deletion from the existing domain update dashboard totals", () => {
    const { state } = setup();
    const a = state.createTask({ title: "First task", category: "Work" });
    const b = state.createTask({ title: "Second task", category: "Work" });
    state.completeTasks([a.id, b.id]);
    assert.equal(getDashboardStats(state.getTasks(), state.getCategories(), now).completed, 2);
    state.clearCompletedTasks();
    assert.equal(getDashboardStats(state.getTasks(), state.getCategories(), now).total, 0);
});
