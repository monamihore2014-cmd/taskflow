import test from "node:test";
import assert from "node:assert/strict";
import { StorageService, StorageError } from "../js/services/storage-service.js";
import { createDefaultData, STORAGE_KEY, SCHEMA_VERSION } from "../js/utils/constants.js";
import { TaskManager } from "../js/models/task-manager.js";

function memoryStorage(initial = null) {
    const entries = new Map(initial === null ? [] : [[STORAGE_KEY, initial]]);
    return {
        getItem: (key) => (entries.has(key) ? entries.get(key) : null),
        setItem: (key, value) => entries.set(key, String(value))
    };
}
const stored = (data) => memoryStorage(JSON.stringify(data));
const errorCode = (code) => (error) => error instanceof StorageError && error.code === code;

function populatedData() {
    const data = createDefaultData();
    const result = new TaskManager([], data.categories).create({
        title: "Review storage",
        category: "Study"
    });
    data.tasks = result.manager.toJSON();
    return data;
}

test("initialization writes defaults once and preserves an existing document", () => {
    const mem = memoryStorage();
    const service = new StorageService(mem);
    assert.deepEqual(service.initialize(), createDefaultData());
    assert.deepEqual(JSON.parse(mem.getItem(STORAGE_KEY)), createDefaultData());
    const next = populatedData();
    service.saveData(next);
    assert.deepEqual(service.initialize(), next);
});

test("readData returns defaults without writing when nothing exists", () => {
    const mem = memoryStorage();
    assert.deepEqual(new StorageService(mem).readData(), createDefaultData());
    assert.equal(mem.getItem(STORAGE_KEY), null);
});

test("validated persisted records round-trip and are detached", () => {
    const data = populatedData();
    const mem = memoryStorage();
    const service = new StorageService(mem);
    service.saveData(data);
    data.tasks[0].title = "Mutated externally";
    const saved = service.readData();
    assert.equal(saved.tasks[0].title, "Review storage");
    saved.settings.userName = "Changed";
    assert.equal(service.readData().settings.userName, "");
});

test("corrupt JSON returns temporary defaults and prevents all normal writes", () => {
    const mem = memoryStorage("{bad json");
    const service = new StorageService(mem);
    const result = service.loadData();
    assert.equal(result.recoveryRequired, true);
    assert.equal(result.error.code, "CORRUPT_JSON");
    assert.deepEqual(result.data, createDefaultData());
    assert.throws(() => service.saveData(createDefaultData()), errorCode("CORRUPT_JSON"));
    assert.throws(() => service.saveTheme("dark"), errorCode("CORRUPT_JSON"));
    assert.equal(mem.getItem(STORAGE_KEY), "{bad json");
});

test("future schemas are never overwritten or migrated implicitly", () => {
    const data = { ...createDefaultData(), schemaVersion: SCHEMA_VERSION + 1 };
    const mem = stored(data);
    const service = new StorageService(mem);
    assert.throws(() => service.readData(), errorCode("UNSUPPORTED_SCHEMA"));
    assert.throws(() => service.saveData(createDefaultData()), errorCode("UNSUPPORTED_SCHEMA"));
    assert.equal(mem.getItem(STORAGE_KEY), JSON.stringify(data));
});

test("a stored JSON null is invalid rather than a missing record", () => {
    const mem = memoryStorage("null");
    const service = new StorageService(mem);
    assert.equal(service.loadData().error.code, "INVALID_DATA");
    assert.equal(mem.getItem(STORAGE_KEY), "null");
});

test("invalid task references and duplicate IDs are rejected before saving", () => {
    const data = populatedData();
    const mem = stored(data);
    const service = new StorageService(mem);
    assert.throws(
        () => service.saveData({ ...data, tasks: [{ ...data.tasks[0], category: "Unknown" }] }),
        errorCode("INVALID_DATA")
    );
    assert.throws(
        () => service.saveData({ ...data, tasks: [data.tasks[0], data.tasks[0]] }),
        errorCode("INVALID_DATA")
    );
    assert.equal(mem.getItem(STORAGE_KEY), JSON.stringify(data));
});

test("malformed stored task and category data is not overwritten", () => {
    const data = populatedData();
    data.tasks[0].title = "x";
    const mem = stored(data);
    const service = new StorageService(mem);
    assert.equal(service.loadData().error.code, "INVALID_DATA");
    assert.throws(() => service.saveData(createDefaultData()), errorCode("INVALID_DATA"));
    assert.equal(mem.getItem(STORAGE_KEY), JSON.stringify(data));
});

test("protected category IDs, names and flags cannot be changed or removed", () => {
    const data = createDefaultData();
    const service = new StorageService(stored(data));
    for (const categories of [
        data.categories.slice(1),
        data.categories.map((c, i) => (i === 0 ? { ...c, name: "Renamed" } : c)),
        data.categories.map((c, i) => (i === 0 ? { ...c, isDefault: false } : c)),
        [...data.categories, { id: "custom", name: "work", isDefault: false }],
        [...data.categories, { id: "work", name: "Projects", isDefault: false }]
    ]) {
        assert.throws(() => service.saveData({ ...data, categories }), errorCode("INVALID_DATA"));
    }
});

test("custom category names and IDs must be unique, names are case insensitive", () => {
    const data = createDefaultData();
    const service = new StorageService(stored(data));
    const category = { id: "projects", name: "Projects", isDefault: false };
    const next = { ...data, categories: [...data.categories, category] };
    service.saveData(next);
    for (const duplicate of [
        { id: "projects", name: "Research", isDefault: false },
        { id: "research", name: "PROJECTS", isDefault: false }
    ]) {
        assert.throws(
            () => service.saveData({ ...next, categories: [...next.categories, duplicate] }),
            errorCode("INVALID_DATA")
        );
    }
});

test("invalid settings are rejected without changing saved bytes", () => {
    const data = createDefaultData();
    const mem = stored(data);
    const service = new StorageService(mem);
    for (const patch of [
        { userName: "a".repeat(41) },
        { theme: "unknown" },
        { weatherCity: "  " },
        { temperatureUnit: "kelvin" },
        { showQuote: 1 },
        { showWeather: "true" },
        { defaultSort: { field: "status", direction: "asc" } },
        { defaultSort: { field: "title", direction: "up" } }
    ]) {
        assert.throws(
            () => service.saveData({ ...data, settings: { ...data.settings, ...patch } }),
            errorCode("INVALID_DATA")
        );
    }
    assert.equal(mem.getItem(STORAGE_KEY), JSON.stringify(data));
});

test("theme API initializes defaults and persists all three modes", () => {
    const mem = memoryStorage();
    const service = new StorageService(mem);
    assert.equal(service.readTheme(), "system");
    for (const theme of ["light", "dark", "system"]) {
        service.saveTheme(theme);
        assert.equal(new StorageService(mem).readTheme(), theme);
    }
    assert.throws(() => service.saveTheme("invalid"), errorCode("INVALID_DATA"));
});

test("theme updates preserve tasks, categories, and other settings", () => {
    const data = populatedData();
    data.settings.userName = "Monami";
    data.settings.showQuote = false;
    data.settings.defaultSort = { field: "priority", direction: "desc" };
    const service = new StorageService(stored(data));
    service.saveTheme("dark");
    assert.deepEqual(service.readData(), {
        ...data,
        settings: { ...data.settings, theme: "dark" }
    });
});

test("read failure returns explicit recovery state and does not write", () => {
    let writes = 0;
    const service = new StorageService({
        getItem() {
            throw new Error("Access denied");
        },
        setItem() {
            writes++;
        }
    });
    assert.equal(service.loadData().error.code, "READ_FAILED");
    assert.throws(() => service.saveData(createDefaultData()), errorCode("READ_FAILED"));
    assert.equal(writes, 0);
});

test("write failures report a typed error and leave earlier data intact", () => {
    const data = populatedData();
    const mem = stored(data);
    const service = new StorageService({
        getItem: mem.getItem,
        setItem() {
            throw new Error("Quota exceeded");
        }
    });
    assert.throws(() => service.saveTheme("dark"), errorCode("WRITE_FAILED"));
    assert.throws(() => service.saveData(createDefaultData()), errorCode("WRITE_FAILED"));
    assert.equal(mem.getItem(STORAGE_KEY), JSON.stringify(data));
});

test("initialization write failure produces temporary defaults with recovery flag", () => {
    const service = new StorageService({
        getItem() {
            return null;
        },
        setItem() {
            throw new Error("Disabled");
        }
    });
    const result = service.loadData();
    assert.equal(result.recoveryRequired, true);
    assert.equal(result.error.code, "WRITE_FAILED");
    assert.deepEqual(result.data, createDefaultData());
});
