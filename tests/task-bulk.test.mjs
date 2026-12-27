import test from "node:test";
import assert from "node:assert/strict";
import { TaskManager } from "../js/models/task-manager.js";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import { createDefaultData } from "../js/utils/constants.js";
import { TaskSelection } from "../js/utils/task-selection.js";
import { queryTasks } from "../js/utils/task-query.js";

function fixture() {
    const data = createDefaultData();
    const make = (id, completed, day) => {
        const timestamp = "2020-01-0" + day + "T00:00:00.000Z";
        return {
            id,
            title: "Task " + id,
            description: "",
            category: "Work",
            priority: "Medium",
            dueDate: null,
            completed,
            createdAt: timestamp,
            updatedAt: timestamp,
            completedAt: completed ? timestamp : null
        };
    };
    data.tasks = [make("a", false, 1), make("b", true, 2), make("c", false, 3)];
    return data;
}

function setup(initial = JSON.stringify(fixture())) {
    let raw = initial;
    let writes = 0;
    let fail = false;
    const storage = new StorageService({
        getItem: () => raw,
        setItem: (_, value) => {
            if (fail) throw new Error("Quota exceeded");
            raw = value;
            writes++;
        }
    });
    const state = new AppState(storage);
    let notifications = 0;
    state.subscribe((snapshot) => {
        assert.deepEqual(snapshot, JSON.parse(raw));
        notifications++;
    });
    return {
        state,
        storage,
        get raw() {
            return raw;
        },
        get writes() {
            return writes;
        },
        get notifications() {
            return notifications;
        },
        failWrites() {
            fail = true;
        }
    };
}

test("bulk completion validates IDs and updates only incomplete selected tasks", () => {
    const data = fixture();
    const manager = new TaskManager(data.tasks, data.categories);
    const result = manager.completeMany(["a", "b", "a"]);
    assert.deepEqual(
        result.tasks.map((task) => task.id),
        ["a"]
    );
    assert.equal(result.manager.getById("a").completed, true);
    assert.equal(result.manager.getById("a").completedAt, result.manager.getById("a").updatedAt);
    assert.deepEqual(result.manager.getById("b").toJSON(), data.tasks[1]);
    assert.deepEqual(result.manager.getById("c").toJSON(), data.tasks[2]);
    assert.deepEqual(manager.toJSON(), data.tasks);
});
test("bulk completion maintains monotonic timestamps if device clock moves backward", () => {
    const data = fixture();
    data.tasks[0].updatedAt = "2099-01-01T00:00:00.000Z";
    const result = new TaskManager(data.tasks, data.categories).completeMany(["a"]);
    assert.equal(result.tasks[0].completedAt, data.tasks[0].updatedAt);
});
test("bulk deletion keeps original manager, ignores duplicate IDs and retains order", () => {
    const data = fixture();
    const manager = new TaskManager(data.tasks, data.categories);
    const result = manager.removeMany(["c", "a", "c"]);
    assert.deepEqual(
        result.tasks.map((task) => task.id),
        ["a", "c"]
    );
    assert.deepEqual(result.manager.toJSON(), [data.tasks[1]]);
    assert.deepEqual(manager.toJSON(), data.tasks);
});
test("clear completed removes only completed tasks", () => {
    const data = fixture();
    const result = new TaskManager(data.tasks, data.categories).clearCompleted();
    assert.deepEqual(
        result.tasks.map((task) => task.id),
        ["b"]
    );
    assert.deepEqual(result.manager.toJSON(), [data.tasks[0], data.tasks[2]]);
});
test("empty and already-completed batches do not construct new managers", () => {
    const data = fixture();
    const manager = new TaskManager(data.tasks, data.categories);
    for (const result of [
        manager.completeMany([]),
        manager.completeMany(["b"]),
        manager.removeMany([])
    ]) {
        assert.equal(result.manager, manager);
        assert.deepEqual(result.tasks, []);
    }
});
test("invalid or missing IDs reject complete and delete batches before mutation", () => {
    const data = fixture();
    const manager = new TaskManager(data.tasks, data.categories);
    for (const ids of [null, "a", ["a", "missing"], ["a", null], ["a", {}], Array(1)]) {
        assert.throws(() => manager.completeMany(ids));
        assert.throws(() => manager.removeMany(ids));
        assert.deepEqual(manager.toJSON(), data.tasks);
    }
});
test("AppState completes multiple tasks with exactly one save and notification", () => {
    const f = setup();
    const result = f.state.completeTasks(["a", "c"]);
    assert.equal(result.length, 2);
    assert.equal(f.writes, 1);
    assert.equal(f.notifications, 1);
    assert.ok(f.state.getTasks().every((task) => task.completed));
    assert.ok(new AppState(f.storage).getTasks().every((task) => task.completed));
});
test("AppState deletes multiple tasks with exactly one save and notification", () => {
    const f = setup();
    assert.equal(f.state.deleteTasks(["a", "c"]).length, 2);
    assert.equal(f.writes, 1);
    assert.equal(f.notifications, 1);
    assert.deepEqual(
        new AppState(f.storage).getTasks().map((task) => task.id),
        ["b"]
    );
});
test("AppState clears all completed tasks, independent of the current query", () => {
    const f = setup();
    assert.deepEqual(
        queryTasks(f.state.getTasks(), { status: "active" }).map((task) => task.id),
        ["a", "c"]
    );
    assert.equal(f.state.clearCompletedTasks().length, 1);
    assert.equal(f.writes, 1);
    assert.equal(f.notifications, 1);
    assert.equal(f.state.getTask("b"), null);
});
test("all no-op batches skip persistence and notifications", () => {
    const f = setup();
    assert.deepEqual(f.state.completeTasks(["b"]), []);
    assert.deepEqual(f.state.deleteTasks([]), []);
    assert.equal(f.writes, 0);
    assert.equal(f.notifications, 0);
    f.state.clearCompletedTasks();
    assert.deepEqual(f.state.clearCompletedTasks(), []);
    assert.equal(f.writes, 1);
    assert.equal(f.notifications, 1);
});
for (const [name, operation] of [
    ["completion", (state) => state.completeTasks(["a", "c"])],
    ["deletion", (state) => state.deleteTasks(["a", "c"])],
    ["clear completed", (state) => state.clearCompletedTasks()]
]) {
    test("failed persistence rolls back the entire " + name + " batch", () => {
        const f = setup();
        const before = f.state.getSnapshot();
        const raw = f.raw;
        f.failWrites();
        assert.throws(
            () => operation(f.state),
            (error) => error.code === "WRITE_FAILED"
        );
        assert.deepEqual(f.state.getSnapshot(), before);
        assert.equal(f.raw, raw);
        assert.equal(f.writes, 0);
        assert.equal(f.notifications, 0);
    });
}
test("AppState rejects invalid IDs without saving or notifying", () => {
    const f = setup();
    assert.throws(() => f.state.completeTasks(["a", "missing"]));
    assert.throws(() => f.state.deleteTasks(["a", "missing"]));
    assert.equal(f.writes, 0);
    assert.equal(f.notifications, 0);
    assert.deepEqual(f.state.getSnapshot(), fixture());
});
test("recovery mode prevents all bulk writes, even empty batches", () => {
    const f = setup("invalid");
    assert.equal(f.state.recoveryRequired, true);
    assert.throws(() => f.state.completeTasks([]));
    assert.throws(() => f.state.deleteTasks([]));
    assert.throws(() => f.state.clearCompletedTasks());
    assert.equal(f.raw, "invalid");
    assert.equal(f.writes, 0);
});
test("individual selection is independent of completion and reports mixed state", () => {
    const selection = new TaskSelection();
    selection.reconcile(fixture().tasks);
    selection.toggle("a", true);
    assert.deepEqual(selection.summary, {
        count: 1,
        allChecked: false,
        indeterminate: true,
        canComplete: true
    });
    selection.toggle("a", false);
    selection.toggle("b", true);
    assert.equal(selection.summary.canComplete, false);
    assert.deepEqual(selection.ids, ["b"]);
});
test("select all includes only current visible tasks and supports deselect all", () => {
    const selection = new TaskSelection();
    selection.reconcile(fixture().tasks.filter((task) => !task.completed));
    selection.selectAll(true);
    assert.deepEqual(selection.ids, ["a", "c"]);
    assert.equal(selection.summary.allChecked, true);
    selection.selectAll(false);
    assert.deepEqual(selection.ids, []);
    assert.equal(selection.summary.indeterminate, false);
});
test("sort preserves selection and filtering out a row removes it permanently from selection", () => {
    const selection = new TaskSelection();
    const tasks = fixture().tasks;
    selection.reconcile(tasks);
    selection.selectAll(true);
    selection.reconcile([...tasks].reverse());
    assert.equal(selection.summary.count, 3);
    selection.reconcile([tasks[2]]);
    assert.deepEqual(selection.ids, ["c"]);
    selection.reconcile(tasks);
    assert.deepEqual(selection.ids, ["c"]);
    assert.equal(selection.summary.indeterminate, true);
});
test("state changes refresh completion capability and prune deleted IDs", () => {
    const selection = new TaskSelection();
    const f = setup();
    selection.reconcile(f.state.getTasks());
    selection.toggle("a", true);
    f.state.completeTasks(["a"]);
    selection.reconcile(f.state.getTasks());
    assert.equal(selection.summary.canComplete, false);
    f.state.deleteTasks(["a"]);
    selection.reconcile(f.state.getTasks());
    assert.equal(selection.summary.count, 0);
});
test("empty lists and unknown IDs cannot become selected; clearing does not mutate returned IDs", () => {
    const selection = new TaskSelection();
    selection.reconcile([]);
    selection.selectAll(true);
    selection.toggle("unknown", true);
    assert.deepEqual(selection.summary, {
        count: 0,
        allChecked: false,
        indeterminate: false,
        canComplete: false
    });
    selection.reconcile(fixture().tasks);
    selection.selectAll(true);
    selection.ids.pop();
    assert.equal(selection.summary.count, 3);
    selection.clear();
    assert.equal(selection.summary.count, 0);
});
