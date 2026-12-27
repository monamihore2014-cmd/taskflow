import test from "node:test";
import assert from "node:assert/strict";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import { createDefaultData, STORAGE_KEY } from "../js/utils/constants.js";
import { Task } from "../js/models/task.js";
import { createThemeController } from "../js/ui/theme.js";

function setup(initial = null, options) {
    let raw = initial;
    let writes = 0;
    let fail = false;
    const memory = {
        getItem(key) {
            assert.equal(key, STORAGE_KEY);
            return raw;
        },
        setItem(key, value) {
            assert.equal(key, STORAGE_KEY);
            if (fail) throw new Error("Storage quota");
            raw = value;
            writes++;
        }
    };
    const storage = new StorageService(memory);
    const state = new AppState(storage, options);
    return {
        state,
        storage,
        get raw() {
            return raw;
        },
        get writes() {
            return writes;
        },
        failWrites(value) {
            fail = value;
        }
    };
}
const input = { title: "Review TaskFlow", category: "Study" };
const errorCode = (code) => (error) => error.code === code;

test("initializes defaults once and reads the persisted snapshot", () => {
    const f = setup();
    assert.deepEqual(f.state.getSnapshot(), createDefaultData());
    assert.equal(f.writes, 1);
    assert.deepEqual(new AppState(f.storage).getSnapshot(), createDefaultData());
    assert.equal(f.writes, 1);
    assert.equal(f.state.recoveryRequired, false);
});

test("creates and rehydrates a persisted Task instance", () => {
    const { state, storage } = setup();
    const task = state.createTask(input);
    assert.ok(task instanceof Task);
    assert.deepEqual(new AppState(storage).getTask(task.id).toJSON(), task.toJSON());
});

test("updates only editable task fields and preserves identity", () => {
    const { state, storage } = setup();
    const task = state.createTask(input);
    const updated = state.updateTask(task.id, { title: "Review architecture" });
    assert.equal(updated.id, task.id);
    assert.equal(updated.createdAt, task.createdAt);
    assert.equal(task.title, input.title);
    assert.equal(storage.readData().tasks[0].title, updated.title);
});

test("completes and reopens a task with consistent timestamps", () => {
    const { state, storage } = setup();
    const task = state.createTask(input);
    const done = state.completeTask(task.id);
    assert.equal(done.completed, true);
    assert.ok(done.completedAt);
    assert.equal(done.completedAt, done.updatedAt);
    assert.equal(storage.readData().tasks[0].completed, true);
    const reopened = state.reopenTask(task.id);
    assert.equal(reopened.completed, false);
    assert.equal(reopened.completedAt, null);
    assert.equal(storage.readData().tasks[0].completedAt, null);
});

test("deletes a task and persists an empty collection", () => {
    const { state, storage } = setup();
    const task = state.createTask(input);
    assert.equal(state.deleteTask(task.id).id, task.id);
    assert.equal(state.getTask(task.id), null);
    assert.deepEqual(storage.readData().tasks, []);
});

test("snapshots, settings, categories and task arrays are detached", () => {
    const { state } = setup();
    const task = state.createTask(input);
    const snapshot = state.getSnapshot();
    snapshot.tasks[0].title = "Changed";
    snapshot.categories[0].name = "Changed";
    snapshot.settings.defaultSort.field = "title";
    state.getTasks().pop();
    assert.throws(() => {
        task.title = "Changed";
    }, TypeError);
    assert.equal(state.getTask(task.id).title, input.title);
    assert.equal(state.getCategories()[0].name, "Work");
    assert.equal(state.getSettings().defaultSort.field, "dueDate");
});

test("publishes once after persistence; unsubscribing stops notifications", () => {
    const { state, storage } = setup();
    const received = [];
    const unsubscribe = state.subscribe((snapshot) => {
        assert.deepEqual(storage.readData(), snapshot);
        received.push(snapshot);
    });
    assert.equal(received.length, 0);
    state.createTask(input);
    assert.equal(received.length, 1);
    unsubscribe();
    state.updateSettings({ theme: "dark" });
    assert.equal(received.length, 1);
});

test("no-op task and settings commands neither write nor publish", () => {
    const f = setup();
    const task = f.state.createTask(input);
    f.state.completeTask(task.id);
    const writes = f.writes;
    let calls = 0;
    f.state.subscribe(() => calls++);
    f.state.updateTask(task.id, { title: input.title });
    f.state.completeTask(task.id);
    f.state.updateSettings({ theme: "system" });
    assert.equal(f.writes, writes);
    assert.equal(calls, 0);
});

test("failed writes leave state, storage and observers unchanged; retry works", () => {
    const f = setup();
    const task = f.state.createTask(input);
    const before = f.state.getSnapshot();
    const raw = f.raw;
    let calls = 0;
    f.state.subscribe(() => calls++);
    f.failWrites(true);
    assert.throws(() => f.state.completeTask(task.id), errorCode("WRITE_FAILED"));
    assert.throws(() => f.state.updateSettings({ theme: "dark" }), errorCode("WRITE_FAILED"));
    assert.deepEqual(f.state.getSnapshot(), before);
    assert.equal(f.raw, raw);
    assert.equal(calls, 0);
    f.failWrites(false);
    f.state.completeTask(task.id);
    assert.equal(calls, 1);
});

test("invalid commands never reach persistence or observers", () => {
    const f = setup();
    let calls = 0;
    f.state.subscribe(() => calls++);
    assert.throws(() => f.state.createTask({ ...input, title: "x" }));
    assert.throws(() => f.state.updateSettings({ theme: "invalid" }));
    assert.throws(() => f.state.updateSettings({ unknown: true }));
    assert.throws(() => f.state.updateSettings({ defaultSort: { direction: "desc" } }));
    assert.throws(() => f.state.deleteTask("unknown"));
    assert.equal(f.writes, 1);
    assert.equal(calls, 0);
});

test("recovery defaults are read-only and preserve corrupt data", () => {
    const f = setup("{bad JSON");
    assert.equal(f.state.recoveryRequired, true);
    assert.equal(f.state.recoveryError.code, "CORRUPT_JSON");
    assert.deepEqual(f.state.getSnapshot(), createDefaultData());
    assert.throws(() => f.state.createTask(input), errorCode("CORRUPT_JSON"));
    assert.throws(() => f.state.updateSettings({ theme: "dark" }), errorCode("CORRUPT_JSON"));
    assert.equal(f.raw, "{bad JSON");
    assert.equal(f.writes, 0);
});

test("settings changes retain tasks and categories across reload", () => {
    const { state, storage } = setup();
    state.createTask(input);
    const before = state.getSnapshot();
    state.updateSettings({
        userName: " Monami ",
        theme: "dark",
        defaultSort: { field: "priority", direction: "desc" }
    });
    const after = new AppState(storage).getSnapshot();
    assert.deepEqual(after.tasks, before.tasks);
    assert.deepEqual(after.categories, before.categories);
    assert.equal(after.settings.userName, "Monami");
    assert.equal(after.settings.theme, "dark");
    assert.deepEqual(after.settings.defaultSort, { field: "priority", direction: "desc" });
});

test("listener exceptions and mutation cannot affect later listeners or commits", () => {
    const errors = [];
    const { state } = setup(null, { onListenerError: (error) => errors.push(error) });
    let received;
    state.subscribe((snapshot) => {
        snapshot.tasks.length = 0;
        throw new Error("Render failure");
    });
    state.subscribe((snapshot) => {
        received = snapshot;
    });
    state.createTask(input);
    assert.equal(received.tasks.length, 1);
    assert.equal(state.getTasks().length, 1);
    assert.equal(errors.length, 1);
});

test("reentrant mutations during notifications are rejected", () => {
    const errors = [];
    const { state } = setup(null, { onListenerError: (error) => errors.push(error) });
    state.subscribe(() => state.updateSettings({ theme: "dark" }));
    state.createTask(input);
    assert.equal(state.getSettings().theme, "system");
    assert.match(errors[0].message, /notification/);
});

test("theme controller supports light, dark, live system changes and persisted reload", () => {
    const f = setup();
    let applied;
    let handler;
    const mediaQuery = {
        matches: false,
        addEventListener(type, fn) {
            handler = fn;
        },
        removeEventListener() {
            handler = undefined;
        }
    };
    const root = {
        setAttribute(name, value) {
            assert.equal(name, "data-bs-theme");
            applied = value;
        }
    };
    const theme = createThemeController({
        root,
        mediaQuery,
        initialPreference: f.state.getSettings().theme
    });
    f.state.subscribe(({ settings }) => theme.setPreference(settings.theme));
    assert.equal(applied, "light");
    f.state.updateSettings({ theme: "dark" });
    assert.equal(applied, "dark");
    f.state.updateSettings({ theme: "light" });
    mediaQuery.matches = true;
    handler();
    assert.equal(applied, "light");
    f.state.updateSettings({ theme: "system" });
    assert.equal(applied, "dark");
    mediaQuery.matches = false;
    handler();
    assert.equal(applied, "light");
    f.failWrites(true);
    assert.throws(() => f.state.updateSettings({ theme: "dark" }));
    assert.equal(theme.preference, "system");
    assert.equal(applied, "light");
    assert.equal(new AppState(f.storage).getSettings().theme, "system");
    theme.destroy();
    assert.equal(handler, undefined);
});
