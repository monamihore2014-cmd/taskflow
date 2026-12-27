import test from "node:test";
import assert from "node:assert/strict";
import { Task } from "../js/models/task.js";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import {
    createDefaultData,
    UPCOMING_GROUP_KEYS,
    UPCOMING_VIEW_KEY,
    STORAGE_KEY
} from "../js/utils/constants.js";
import {
    calendarDayDifference,
    daysUntilWeekEnd,
    upcomingGroup,
    groupUpcomingTasks
} from "../js/utils/upcoming-groups.js";
import { taskDueDate } from "../js/ui/task-renderer.js";

const data = createDefaultData();
const now = new Date(2026, 11, 21, 10); // Monday
const stamp = "2026-12-01T00:00:00.000Z";
function task(id, dueDate, options = {}) {
    return Task.fromJSON(
        {
            id,
            title: "Task " + id,
            description: "",
            category: "Work",
            priority: "Medium",
            dueDate,
            completed: false,
            completedAt: null,
            createdAt: stamp,
            updatedAt: stamp,
            ...options
        },
        data.categories
    );
}
const fixture = [
    task("later", "2026-12-28"),
    task("today", "2026-12-21"),
    task("overdue", "2026-12-20"),
    task("undated", null),
    task("this-week", "2026-12-27"),
    task("tomorrow", "2026-12-22"),
    task("done", "2026-12-20", { completed: true, completedAt: stamp })
];
const ids = (tasks) => tasks.map((item) => item.id);

test("calendar differences handle leap day, month and year boundaries", () => {
    assert.equal(calendarDayDifference("2028-03-01", "2028-02-28"), 2);
    assert.equal(calendarDayDifference("2027-01-01", "2026-12-31"), 1);
    assert.equal(calendarDayDifference("2026-12-31", "2027-01-01"), -1);
    assert.equal(calendarDayDifference("2026-01-01", "2026-01-01"), 0);
});
test("calendar differences ignore 23-hour and 25-hour DST days", () => {
    assert.equal(calendarDayDifference("2026-03-09", "2026-03-08"), 1);
    assert.equal(calendarDayDifference("2026-11-02", "2026-11-01"), 1);
});
test("invalid calendar inputs are rejected rather than rolled over", () => {
    for (const key of ["2026-02-30", "2026-13-01", "2026-1-01", "bad", null]) {
        assert.throws(() => calendarDayDifference(key, "2026-12-21"), TypeError);
    }
});
test("Monday–Sunday remaining week days", () => {
    assert.equal(daysUntilWeekEnd("2026-12-21"), 6);
    assert.equal(daysUntilWeekEnd("2026-12-26"), 1);
    assert.equal(daysUntilWeekEnd("2026-12-27"), 0);
});
test("classifies every supported group from one calendar reference", () => {
    assert.equal(upcomingGroup("2026-12-20", "2026-12-21"), "overdue");
    assert.equal(upcomingGroup("2026-12-21", "2026-12-21"), "today");
    assert.equal(upcomingGroup("2026-12-22", "2026-12-21"), "tomorrow");
    assert.equal(upcomingGroup("2026-12-27", "2026-12-21"), "this-week");
    assert.equal(upcomingGroup("2026-12-28", "2026-12-21"), "later");
    assert.equal(upcomingGroup(null, "2026-12-21"), "no-due-date");
});
test("Sunday treats next Monday as Tomorrow and Tuesday as Later", () => {
    assert.equal(upcomingGroup("2026-12-28", "2026-12-27"), "tomorrow");
    assert.equal(upcomingGroup("2026-12-29", "2026-12-27"), "later");
});
test("Saturday gives Sunday to Tomorrow, not This Week", () => {
    assert.equal(upcomingGroup("2026-12-27", "2026-12-26"), "tomorrow");
    assert.equal(upcomingGroup("2026-12-28", "2026-12-26"), "later");
});
test("This Week can cross a year boundary", () => {
    assert.equal(upcomingGroup("2027-01-01", "2026-12-29"), "this-week");
    assert.equal(upcomingGroup("2027-01-04", "2026-12-29"), "later");
});
test("all six groups are returned in fixed order with accurate counts", () => {
    const { todayKey, groups } = groupUpcomingTasks(fixture, now);
    assert.equal(todayKey, "2026-12-21");
    assert.deepEqual(Object.keys(groups), UPCOMING_GROUP_KEYS);
    assert.equal(Object.values(groups).flat().length, 6);
    for (const key of UPCOMING_GROUP_KEYS)
        assert.deepEqual(ids(groups[key]), [key === "no-due-date" ? "undated" : key]);
});
test("completed tasks never enter any group, including undated and future tasks", () => {
    const input = [null, "2026-12-20", "2026-12-21", "2099-01-01"].map((date, i) =>
        task("done-" + i, date, { completed: true, completedAt: stamp })
    );
    assert.ok(
        Object.values(groupUpcomingTasks(input, now).groups).every((group) => group.length === 0)
    );
});
test("empty input keeps all six groups with zero tasks", () => {
    const { groups } = groupUpcomingTasks([], now);
    assert.equal(Object.keys(groups).length, 6);
    assert.ok(Object.values(groups).every((group) => group.length === 0));
});
test("groups sort by due date then descending priority and stable IDs", () => {
    const input = [
        task("z", "2026-12-27", { priority: "High" }),
        task("b", "2026-12-24", { priority: "Medium" }),
        task("c", "2026-12-24", { priority: "High" }),
        task("a", "2026-12-24", { priority: "Medium" })
    ];
    const before = ids(input);
    assert.deepEqual(ids(groupUpcomingTasks(Object.freeze(input), now).groups["this-week"]), [
        "c",
        "a",
        "b",
        "z"
    ]);
    assert.deepEqual(ids(input), before);
});
test("undated tasks order by priority then creation timestamp", () => {
    const early = "2026-11-01T00:00:00.000Z";
    const input = [
        task("late", null, { priority: "High" }),
        task("early", null, { priority: "High", createdAt: early }),
        task("low", null, { priority: "Low" })
    ];
    assert.deepEqual(ids(groupUpcomingTasks(input, now).groups["no-due-date"]), [
        "early",
        "late",
        "low"
    ]);
});
test("local midnight recomputes all groups without changing task data", () => {
    const before = fixture.map((item) => item.toJSON());
    const { groups } = groupUpcomingTasks(fixture, new Date(2026, 11, 22, 0, 1));
    assert.deepEqual(ids(groups.overdue), ["overdue", "today"]);
    assert.deepEqual(ids(groups.today), ["tomorrow"]);
    assert.deepEqual(
        fixture.map((item) => item.toJSON()),
        before
    );
});
test("shared due-date presentation covers relative, overdue, undated and cross-year labels", () => {
    assert.equal(taskDueDate("2026-12-20", false, "2026-12-21").relative, "1 day overdue");
    assert.equal(taskDueDate("2026-12-21", false, "2026-12-21").relative, "Due today");
    assert.equal(taskDueDate("2026-12-22", false, "2026-12-21").relative, "Due tomorrow");
    assert.equal(
        taskDueDate("2027-01-01", false, "2026-12-21").absolute,
        new Intl.DateTimeFormat(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
            timeZone: "UTC"
        }).format(new Date("2027-01-01T00:00:00Z"))
    );
    assert.equal(taskDueDate(null, false, "2026-12-21").absolute, "No due date");
});
function memory() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value)
    };
}
test("accordion defaults open Overdue and Today on first visit", () => {
    const storage = new StorageService(memory(), memory());
    assert.deepEqual(storage.readUpcomingView(), ["overdue", "today"]);
});
test("accordion session state persists canonical order and all-collapsed preference", () => {
    const local = memory(),
        session = memory();
    const storage = new StorageService(local, session);
    storage.saveUpcomingView(["later", "today", "later"]);
    assert.deepEqual(new StorageService(local, session).readUpcomingView(), ["today", "later"]);
    assert.deepEqual(JSON.parse(session.getItem(UPCOMING_VIEW_KEY)), {
        openGroups: ["today", "later"]
    });
    storage.saveUpcomingView([]);
    assert.deepEqual(storage.readUpcomingView(), []);
});
test("accordion preferences never write to persistent task data", () => {
    const local = memory(),
        session = memory();
    const storage = new StorageService(local, session);
    const state = new AppState(storage);
    state.createTask({ title: "Persisted task", category: "Work" });
    const before = local.getItem(STORAGE_KEY);
    storage.saveUpcomingView(["today", "later"]);
    assert.equal(local.getItem(STORAGE_KEY), before);
    assert.equal(local.getItem(UPCOMING_VIEW_KEY), null);
    assert.equal(session.getItem(STORAGE_KEY), null);
});
test("invalid accordion data falls back without blocking AppState", () => {
    const local = memory(),
        session = memory();
    const storage = new StorageService(local, session);
    for (const invalid of [
        "broken",
        "null",
        "[]",
        '{"openGroups":"today"}',
        '{"openGroups":["unknown"]}'
    ]) {
        session.setItem(UPCOMING_VIEW_KEY, invalid);
        assert.deepEqual(storage.readUpcomingView(), ["overdue", "today"]);
    }
    const state = new AppState(storage);
    assert.equal(state.recoveryRequired, false);
    assert.ok(state.createTask({ title: "Valid task", category: "Work" }));
});
test("invalid accordion save is rejected and previous preference remains", () => {
    const storage = new StorageService(memory(), memory());
    storage.saveUpcomingView(["today"]);
    for (const invalid of [null, "today", ["unknown"], [undefined], Array(1)]) {
        assert.throws(
            () => storage.saveUpcomingView(invalid),
            (e) => e.code === "INVALID_VIEW"
        );
    }
    assert.deepEqual(storage.readUpcomingView(), ["today"]);
});
test("session read/write failures do not cause application recovery", () => {
    const local = memory();
    const session = {
        getItem() {
            throw Error("blocked");
        },
        setItem() {
            throw Error("blocked");
        }
    };
    const storage = new StorageService(local, session);
    assert.deepEqual(storage.readUpcomingView(), ["overdue", "today"]);
    assert.throws(
        () => storage.saveUpcomingView(["later"]),
        (e) => e.code === "SESSION_WRITE_FAILED"
    );
    const state = new AppState(storage);
    assert.equal(state.recoveryRequired, false);
    assert.ok(state.createTask({ title: "Still writable", category: "Work" }));
});
test("AppState create, edit, complete, reopen and delete update group projection", () => {
    const storage = new StorageService(memory(), memory());
    const state = new AppState(storage);
    const groups = () => groupUpcomingTasks(state.getTasks(), now).groups;
    const item = state.createTask({
        title: "Upcoming task",
        category: "Work",
        dueDate: "2026-12-21"
    });
    assert.deepEqual(ids(groups().today), [item.id]);
    state.updateTask(item.id, { dueDate: "2026-12-22" });
    assert.deepEqual(ids(groups().tomorrow), [item.id]);
    assert.equal(groups().today.length, 0);
    state.completeTask(item.id);
    assert.equal(groups().tomorrow.length, 0);
    state.reopenTask(item.id);
    assert.equal(groups().tomorrow.length, 1);
    state.deleteTask(item.id);
    assert.equal(groups().tomorrow.length, 0);
});
