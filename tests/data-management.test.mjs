import test from "node:test";
import assert from "node:assert/strict";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import {
    createDefaultData,
    STORAGE_KEY,
    API_CACHE_KEY,
    UPCOMING_VIEW_KEY
} from "../js/utils/constants.js";
import {
    parseBackup,
    serializeBackup,
    buildImport,
    createSampleData,
    MAX_BACKUP_BYTES
} from "../js/utils/data-management.js";
import { validateAppData } from "../js/utils/data-validation.js";
import { ValidationError } from "../js/utils/validation.js";
import { createSettingsController } from "../js/ui/settings-controller.js";
import { getDashboardStats } from "../js/utils/dashboard-stats.js";
import { queryTasks } from "../js/utils/task-query.js";
import { groupUpcomingTasks } from "../js/utils/upcoming-groups.js";

const NOW = new Date(2026, 11, 26, 12);
const iso = NOW.toISOString();
function record(id, category = "Work", completed = false) {
    return {
        id,
        title: "Example task " + id,
        description: "",
        category,
        priority: "Medium",
        dueDate: "2026-12-26",
        completed,
        completedAt: completed ? iso : null,
        createdAt: iso,
        updatedAt: iso
    };
}
function custom(id, name) {
    return { id, name, isDefault: false };
}
function fixture() {
    const data = createDefaultData();
    data.categories.push(custom("projects-id", "Projects"));
    data.tasks.push(record("existing", "Projects"), record("finished", "Work", true));
    data.settings.userName = "Monami";
    data.settings.theme = "dark";
    return data;
}
function setup(initial = JSON.stringify(fixture())) {
    const local = new Map([
        [API_CACHE_KEY, "cache"],
        ["unrelated", "keep"],
        ["taskflow:unrelated", "keep"]
    ]);
    if (initial !== null) local.set(STORAGE_KEY, initial);
    const session = new Map([
        [UPCOMING_VIEW_KEY, "view"],
        ["taskflow:tasks-view", "view"],
        ["other-app", "keep"]
    ]);
    let writes = 0,
        fail = false,
        failRead = false,
        failCleanup = false;
    const storage = new StorageService(
        {
            getItem(key) {
                if (failRead) throw Error("read");
                return local.get(key) ?? null;
            },
            setItem(key, value) {
                if (fail) throw Error("quota");
                local.set(key, value);
                writes++;
            },
            removeItem(key) {
                if (failCleanup) throw Error("cleanup");
                local.delete(key);
            }
        },
        {
            getItem(key) {
                return session.get(key) ?? null;
            },
            setItem(key, value) {
                session.set(key, value);
            },
            removeItem(key) {
                if (failCleanup) throw Error("cleanup");
                session.delete(key);
            }
        }
    );
    const state = new AppState(storage);
    const notifications = [];
    state.subscribe((snapshot, event) => {
        assert.deepEqual(snapshot, storage.readData());
        notifications.push({ snapshot, event });
    });
    return {
        state,
        storage,
        local,
        session,
        notifications,
        get writes() {
            return writes;
        },
        failWrites() {
            fail = true;
        },
        failReads() {
            failRead = true;
        },
        failCleanup() {
            failCleanup = true;
        }
    };
}
function unchanged(f, action, pattern) {
    const before = f.state.getSnapshot(),
        writes = f.writes,
        count = f.notifications.length;
    const local = [...f.local],
        session = [...f.session];
    assert.throws(action, pattern);
    assert.deepEqual(f.state.getSnapshot(), before);
    assert.deepEqual([...f.local], local);
    assert.deepEqual([...f.session], session);
    assert.equal(f.writes, writes);
    assert.equal(f.notifications.length, count);
}
test("export contains only complete schema, tasks, categories and settings and round trips", () => {
    const f = setup();
    const exportText = f.state.exportData();
    assert.deepEqual(Object.keys(JSON.parse(exportText)), [
        "schemaVersion",
        "tasks",
        "categories",
        "settings"
    ]);
    assert.deepEqual(parseBackup(exportText), f.state.getSnapshot());
    assert.equal(f.writes, 0);
    assert.equal(f.notifications.length, 0);
});
test("UTF-8 BOM backup is supported", () => {
    assert.deepEqual(parseBackup("\uFEFF" + serializeBackup(fixture())), fixture());
});
for (const [name, value] of [
    ["empty", ""],
    ["whitespace", "   "],
    ["malformed", "{broken"],
    ["array", "[]"],
    ["null", "null"],
    ["primitive", "42"],
    ["missing fields", "{}"]
]) {
    test("reject " + name + " backup", () =>
        assert.throws(() => parseBackup(value), ValidationError)
    );
}
test("oversized backup rejected before JSON parsing", () => {
    assert.throws(() => parseBackup("a".repeat(MAX_BACKUP_BYTES + 1)), /5 MB/);
});
for (const [name, modify] of [
    [
        "unsupported version",
        (d) => {
            d.schemaVersion = 2;
        }
    ],
    [
        "missing tasks",
        (d) => {
            delete d.tasks;
        }
    ],
    [
        "missing categories",
        (d) => {
            delete d.categories;
        }
    ],
    [
        "missing settings",
        (d) => {
            delete d.settings;
        }
    ],
    [
        "invalid setting",
        (d) => {
            d.settings.theme = "blue";
        }
    ],
    [
        "invalid due date",
        (d) => {
            d.tasks[0].dueDate = "2026-02-30";
        }
    ],
    [
        "inconsistent completion",
        (d) => {
            d.tasks[0].completed = true;
        }
    ],
    [
        "invalid timestamp",
        (d) => {
            d.tasks[0].updatedAt = "yesterday";
        }
    ],
    [
        "missing task field",
        (d) => {
            delete d.tasks[0].title;
        }
    ],
    [
        "duplicate task IDs inside backup",
        (d) => {
            d.tasks.push({ ...d.tasks[0] });
        }
    ],
    [
        "duplicate category names inside backup",
        (d) => {
            d.categories.push(custom("other-id", "projects"));
        }
    ],
    [
        "duplicate category IDs inside backup",
        (d) => {
            d.categories.push(custom("projects-id", "Travel"));
        }
    ],
    [
        "missing protected category",
        (d) => {
            d.categories.pop();
            d.categories.pop();
        }
    ],
    [
        "changed protected category",
        (d) => {
            d.categories[0].name = "New Work";
        }
    ],
    [
        "custom using protected name",
        (d) => {
            d.categories.push(custom("fake", "work"));
        }
    ],
    [
        "dangling task category",
        (d) => {
            d.tasks[0].category = "Missing";
        }
    ]
]) {
    test("reject " + name + " without any write", () => {
        const f = setup(),
            data = fixture();
        modify(data);
        unchanged(f, () => f.state.previewImport(data), ValidationError);
        assert.throws(() => parseBackup(JSON.stringify(data)), ValidationError);
    });
}
test("merge appends tasks, reconciles names case-insensitively and preserves preferences by default", () => {
    const current = fixture(),
        incoming = createDefaultData();
    incoming.categories.push(custom("different-id", "PROJECTS"), custom("new-id", "Travel"));
    incoming.tasks = [record("new-task", "PROJECTS"), record("travel-task", "Travel")];
    const result = buildImport(current, incoming);
    assert.equal(result.categoryMatches, 1);
    assert.equal(result.addedCategories, 1);
    assert.equal(result.data.categories.length, 7);
    assert.equal(result.data.tasks.length, 4);
    assert.equal(result.data.tasks[2].category, "Projects");
    assert.deepEqual(result.data.settings, current.settings);
    assert.deepEqual(result.data.tasks.slice(0, 2), current.tasks);
    assert.equal(incoming.tasks[0].category, "PROJECTS");
});
test("merge remaps task and category ID collisions to fresh IDs without overwriting", () => {
    const current = fixture(),
        incoming = createDefaultData();
    incoming.categories.push(custom("projects-id", "Travel"), custom("reserved-category", "Food"));
    incoming.tasks = [record("existing", "Travel"), record("reserved-task", "Food", true)];
    const ids = ["reserved-category", "fresh-cat", "reserved-task", "fresh-task"];
    const result = buildImport(current, incoming, { generateId: () => ids.shift() });
    assert.equal(result.categoryIdCollisions, 1);
    assert.equal(result.taskIdCollisions, 1);
    assert.equal(result.data.categories.find((c) => c.name === "Travel").id, "fresh-cat");
    assert.equal(result.data.tasks[2].id, "fresh-task");
    assert.equal(result.data.tasks[2].category, "Travel");
    assert.deepEqual(result.data.tasks[3], incoming.tasks[1]);
    assert.deepEqual(result.data.tasks[0], current.tasks[0]);
});
test("same-name different ID always preserves current category identity", () => {
    const incoming = createDefaultData();
    incoming.categories.push(custom("incoming-id", "projects"));
    const result = buildImport(fixture(), incoming);
    assert.equal(result.data.categories.at(-1).id, "projects-id");
    assert.equal(result.data.categories.at(-1).name, "Projects");
});
test("merge can explicitly restore imported settings", () => {
    const incoming = createDefaultData();
    incoming.settings.userName = "Imported";
    const result = buildImport(fixture(), incoming, { useImportedSettings: true });
    assert.deepEqual(result.data.settings, incoming.settings);
});
test("replace uses exactly the validated backup and preserves protected defaults", () => {
    const incoming = createDefaultData();
    const result = buildImport(fixture(), incoming, { mode: "replace" });
    assert.deepEqual(result.data, incoming);
    assert.notEqual(result.data, incoming);
});
test("invalid merge options rejected", () => {
    assert.throws(() => buildImport(fixture(), fixture(), { mode: "unknown" }), ValidationError);
    assert.throws(
        () => buildImport(fixture(), fixture(), { useImportedSettings: "yes" }),
        ValidationError
    );
});
test("merge preview is read only and commit writes once, publishes once", () => {
    const f = setup(),
        backup = fixture();
    const plan = f.state.previewImport(backup);
    assert.equal(plan.before.tasks, 2);
    assert.equal(plan.after.tasks, 4);
    assert.equal(plan.taskIdCollisions, 2);
    assert.equal(f.writes, 0);
    assert.equal(f.notifications.length, 0);
    const result = f.state.confirmDataChange(plan);
    assert.equal(f.writes, 1);
    assert.equal(f.notifications.length, 1);
    assert.equal(f.notifications[0].event.type, "data-replaced");
    assert.deepEqual(result.snapshot, new AppState(f.storage).getSnapshot());
    assert.equal(new Set(result.snapshot.tasks.map((t) => t.id)).size, 4);
});
test("abandoned preview never changes storage", () => {
    const f = setup(),
        before = f.state.getSnapshot();
    f.state.previewImport(createDefaultData(), { mode: "replace" });
    f.state.previewSampleData(NOW);
    f.state.previewReset();
    assert.deepEqual(f.state.getSnapshot(), before);
    assert.equal(f.writes, 0);
});
test("preview metadata and source backup cannot mutate candidate", () => {
    const f = setup(),
        backup = fixture();
    const plan = f.state.previewImport(backup, { mode: "replace" });
    backup.tasks[0].title = "Altered";
    assert.throws(() => {
        plan.after.tasks = 99;
    }, TypeError);
    f.state.confirmDataChange(plan);
    assert.notEqual(f.state.getTasks()[0].title, "Altered");
});
test("forged, foreign, previously committed and stale previews rejected", () => {
    const f = setup(),
        other = setup();
    const plan = f.state.previewReset();
    unchanged(f, () => f.state.confirmDataChange({ ...plan }, "RESET"), /no longer current/);
    unchanged(
        f,
        () => f.state.confirmDataChange(other.state.previewReset(), "RESET"),
        /no longer current/
    );
    f.state.updateSettings({ userName: "Changed" });
    unchanged(f, () => f.state.confirmDataChange(plan, "RESET"), /no longer current/);
    const replacement = f.state.previewReset();
    f.state.confirmDataChange(replacement, "RESET");
    unchanged(f, () => f.state.confirmDataChange(replacement, "RESET"), /no longer current/);
});
test("external persisted changes invalidate preview without overwriting", () => {
    const f = setup(),
        plan = f.state.previewReset();
    const other = new AppState(f.storage);
    other.updateSettings({ userName: "Another tab" });
    unchanged(f, () => f.state.confirmDataChange(plan, "RESET"), { code: "STALE_DATA" });
});
test("external deletion of saved record invalidates normal preview", () => {
    const f = setup(),
        plan = f.state.previewReset();
    f.local.delete(STORAGE_KEY);
    unchanged(f, () => f.state.confirmDataChange(plan, "RESET"), { code: "STALE_DATA" });
});
for (const kind of ["merge", "replace", "sample", "reset"]) {
    test(kind + " failed write leaves state and auxiliary storage untouched", () => {
        const f = setup(),
            plan =
                kind === "reset"
                    ? f.state.previewReset()
                    : kind === "sample"
                      ? f.state.previewSampleData(NOW)
                      : f.state.previewImport(fixture(), { mode: kind });
        f.failWrites();
        unchanged(f, () => f.state.confirmDataChange(plan, "RESET"), { code: "WRITE_FAILED" });
    });
}
test("sample generator yields 12 valid relative-date tasks with six completed", () => {
    const sample = createSampleData(NOW);
    assert.deepEqual(validateAppData(sample), sample);
    assert.equal(sample.tasks.length, 12);
    assert.equal(sample.tasks.filter((t) => t.completed).length, 6);
    assert.equal(
        sample.tasks.find((t) => t.title === "Review JavaScript notes").dueDate,
        "2026-12-26"
    );
    assert.ok(sample.tasks.some((t) => t.dueDate === null));
    assert.equal(new Set(sample.tasks.map((t) => t.id)).size, 12);
});
test("sample confirmation adds data, preserves settings, supports repeated additions", () => {
    const f = setup(),
        before = f.state.getSnapshot();
    f.state.confirmDataChange(f.state.previewSampleData(NOW));
    assert.equal(f.state.getTasks().length, 14);
    assert.deepEqual(f.state.getSettings(), before.settings);
    assert.deepEqual(f.state.getCategories(), before.categories);
    f.state.confirmDataChange(f.state.previewSampleData(NOW));
    assert.equal(f.state.getTasks().length, 26);
    assert.equal(new Set(f.state.getTasks().map((t) => t.id)).size, 26);
});
test("reset requires exact typed confirmation and preserves unrelated storage", () => {
    const f = setup(),
        plan = f.state.previewReset();
    for (const confirmation of ["", "reset", "RESET "]) {
        unchanged(f, () => f.state.confirmDataChange(plan, confirmation), /Type RESET/);
    }
    const result = f.state.confirmDataChange(plan, "RESET");
    assert.deepEqual(result.snapshot, createDefaultData());
    assert.deepEqual(result.cleanupFailures, []);
    assert.equal(f.writes, 1);
    assert.equal(f.notifications.length, 1);
    assert.equal(f.local.get("unrelated"), "keep");
    assert.equal(f.local.get("taskflow:unrelated"), "keep");
    assert.equal(f.session.get("other-app"), "keep");
    assert.equal(f.local.has(API_CACHE_KEY), false);
    assert.equal(f.session.has(UPCOMING_VIEW_KEY), false);
    assert.equal(f.session.has("taskflow:tasks-view"), false);
});
test("reset cleanup error reports partial auxiliary failure but primary data remains reset", () => {
    const f = setup();
    f.failCleanup();
    const result = f.state.confirmDataChange(f.state.previewReset(), "RESET");
    assert.deepEqual(result.snapshot, createDefaultData());
    assert.equal(result.cleanupFailures.length, 3);
    assert.equal(f.writes, 1);
    assert.equal(f.notifications.length, 1);
});
for (const corrupt of [
    "{broken",
    JSON.stringify({ schemaVersion: 99 }),
    JSON.stringify({ schemaVersion: 1 })
]) {
    test("explicit replacement recovers corrupt or unsupported storage: " + corrupt, () => {
        const f = setup(corrupt);
        assert.equal(f.state.recoveryRequired, true);
        assert.throws(() => f.state.exportData());
        assert.throws(() => f.state.previewImport(fixture()));
        assert.throws(() => f.state.previewSampleData(NOW));
        unchanged(f, () => f.state.createCategory("Blocked"), Error);
        const plan = f.state.previewImport(fixture(), { mode: "replace" });
        assert.equal(plan.recovery, true);
        f.state.confirmDataChange(plan);
        assert.equal(f.state.recoveryRequired, false);
        assert.deepEqual(f.state.getSnapshot(), fixture());
        assert.equal(f.writes, 1);
        assert.equal(f.notifications.length, 1);
        f.state.createCategory("New category");
        assert.equal(f.state.getCategories().length, 7);
    });
}
test("corrupt storage can be reset only after exact confirmation", () => {
    const f = setup("{bad");
    const plan = f.state.previewReset();
    unchanged(f, () => f.state.confirmDataChange(plan, "reset"), ValidationError);
    f.state.confirmDataChange(plan, "RESET");
    assert.equal(f.state.recoveryRequired, false);
    assert.deepEqual(f.state.getSnapshot(), createDefaultData());
});
test("recovery write failure keeps original raw data and recovery flag", () => {
    const f = setup("{bad"),
        plan = f.state.previewReset();
    f.failWrites();
    unchanged(f, () => f.state.confirmDataChange(plan, "RESET"), { code: "WRITE_FAILED" });
    assert.equal(f.state.recoveryRequired, true);
});
test("recovery cannot overwrite a valid record restored externally", () => {
    const f = setup("{bad"),
        plan = f.state.previewReset();
    f.local.set(STORAGE_KEY, JSON.stringify(fixture()));
    unchanged(f, () => f.state.confirmDataChange(plan, "RESET"), { code: "STALE_DATA" });
});
test("storage read failure blocks confirmed replacement", () => {
    const f = setup(),
        plan = f.state.previewReset();
    f.failReads();
    unchanged(f, () => f.state.confirmDataChange(plan, "RESET"), { code: "READ_FAILED" });
});
test("replace and reset projections and task manager reflect saved catalog", () => {
    const f = setup(),
        data = createDefaultData();
    data.categories.push(custom("travel-id", "Travel"));
    data.tasks.push(record("travel", "Travel"));
    f.state.confirmDataChange(f.state.previewImport(data, { mode: "replace" }));
    assert.equal(queryTasks(f.state.getTasks(), { category: "Travel" }).length, 1);
    assert.equal(getDashboardStats(f.state.getTasks(), f.state.getCategories(), NOW).total, 1);
    assert.equal(groupUpcomingTasks(f.state.getTasks(), NOW).groups.today[0].category, "Travel");
    assert.throws(
        () => f.state.createTask({ title: "Invalid task", category: "Projects" }),
        ValidationError
    );
    f.state.confirmDataChange(f.state.previewReset(), "RESET");
    assert.equal(f.state.getTasks().length, 0);
    assert.equal(f.state.getCategories().length, 5);
});
test("data replacement invalidates in-flight weather preference validation even if preferences are equal", async () => {
    const f = setup();
    let finish;
    const controller = createSettingsController({
        state: f.state,
        weatherService: {
            lookupCity: () =>
                new Promise((resolve) => {
                    finish = resolve;
                })
        }
    });
    const pending = controller.saveWidgets({
        weatherCity: "Delhi",
        temperatureUnit: "celsius",
        showQuote: true,
        showWeather: true
    });
    f.state.confirmDataChange(f.state.previewImport(fixture(), { mode: "replace" }));
    finish({ label: "Delhi" });
    await assert.rejects(pending, /preferences changed/);
    assert.equal(f.state.getSettings().weatherCity, "Kolkata");
});
