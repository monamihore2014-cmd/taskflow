import test from "node:test";
import assert from "node:assert/strict";
import { DataService } from "../js/services/data-service.js";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import { createDefaultData } from "../js/utils/constants.js";

const data = createDefaultData();
const service = new DataService();
test("DataService validates metadata before reading backup file", async () => {
    let read = false;
    await assert.rejects(
        service.readFile({
            name: "bad.txt",
            size: 10,
            text() {
                read = true;
            }
        }),
        /JSON/
    );
    assert.equal(read, false);
});
test("DataService reads a valid JSON file and validates its schema", async () => {
    const text = service.export(data);
    assert.deepEqual(
        await service.readFile({ name: "backup.json", size: text.length, text: async () => text }),
        data
    );
    await assert.rejects(
        service.readFile({ name: "backup.json", size: 2, text: async () => "{}" })
    );
});
test("DataService preview operations are pure, preserve input, and export round trips", () => {
    const before = structuredClone(data);
    const sample = service.prepareSample(data, new Date(2026, 11, 27, 12));
    assert.equal(sample.incoming.tasks, 12);
    assert.deepEqual(data, before);
    assert.deepEqual(JSON.parse(service.export(sample.data)), sample.data);
    const merged = service.prepareImport(data, sample.data);
    assert.equal(merged.data.tasks.length, 12);
    const replaced = service.prepareImport(sample.data, data, { mode: "replace" });
    assert.equal(replaced.useImportedSettings, true);
    assert.deepEqual(replaced.data, data);
    assert.deepEqual(service.prepareReset(), data);
    assert.deepEqual(service.summarize(data), {
        tasks: 0,
        completed: 0,
        categories: 5,
        customCategories: 0
    });
});
test("AppState delegates read and candidate creation to injected DataService without writing previews", async () => {
    const values = new Map();
    let writes = 0,
        calls = 0;
    const storage = new StorageService({
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => {
            writes++;
            values.set(key, value);
        },
        removeItem: (key) => values.delete(key)
    });
    class TrackingService extends DataService {
        async readFile(file) {
            calls++;
            return super.readFile(file);
        }
        prepareImport(...args) {
            calls++;
            return super.prepareImport(...args);
        }
    }
    const state = new AppState(storage, { dataService: new TrackingService() });
    const text = service.export(data);
    const backup = await state.readBackup({
        name: "backup.json",
        size: text.length,
        text: async () => text
    });
    const start = writes;
    const plan = state.previewImport(backup, { mode: "replace" });
    assert.equal(calls, 2);
    assert.equal(writes, start);
    state.confirmDataChange(plan);
    assert.equal(writes, start + 1);
});
