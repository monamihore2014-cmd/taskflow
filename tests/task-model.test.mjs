import test from "node:test";
import assert from "node:assert/strict";
import { Task } from "../js/models/task.js";
import { createDefaultData, isThemeMode } from "../js/utils/constants.js";
import {
    validateTitle,
    validateDescription,
    validateDueDate,
    validatePriority,
    validateCategory,
    ValidationError
} from "../js/utils/validation.js";
import { localDateKey } from "../js/utils/dates.js";

const categories = createDefaultData().categories;
const input = { title: "  Review notes  ", category: "Study" };

test("preserves theme and category defaults", () => {
    assert.equal(createDefaultData().settings.theme, "system");
    assert.equal(categories.length, 5);
    assert.ok(isThemeMode("dark"));
});
test("title and description boundaries", () => {
    assert.equal(validateTitle(" abc "), "abc");
    assert.equal(validateTitle("a".repeat(100)).length, 100);
    for (const value of ["", "  ", "ab", "a".repeat(101), 1]) {
        assert.throws(() => validateTitle(value), ValidationError);
    }
    assert.equal(validateDescription(), "");
    assert.equal(validateDescription("a".repeat(500)).length, 500);
    assert.throws(() => validateDescription("a".repeat(501)), ValidationError);
    assert.throws(() => validateDescription(null), ValidationError);
});
test("priority and current category membership", () => {
    assert.equal(validatePriority("Medium"), "Medium");
    assert.throws(() => validatePriority("Urgent"), ValidationError);
    assert.throws(() => validateCategory("Projects", categories), ValidationError);
    assert.equal(validateCategory("Projects", [...categories, { name: "Projects" }]), "Projects");
});
test("calendar validation handles leap years and rejects rollover", () => {
    assert.equal(validateDueDate("2028-02-29"), "2028-02-29");
    assert.equal(validateDueDate(null), null);
    for (const value of ["2026-02-29", "2026-02-30", "2026-13-01", "2026-1-01", "", 1]) {
        assert.throws(() => validateDueDate(value), ValidationError);
    }
    assert.equal(localDateKey(new Date(2026, 0, 2, 0, 15)), "2026-01-02");
});
test("creation produces exactly ten stored properties and defaults", () => {
    const task = Task.create(input, categories);
    assert.equal(task.title, "Review notes");
    assert.equal(task.priority, "Medium");
    assert.equal(task.dueDate, null);
    assert.equal(task.completed, false);
    assert.equal(task.completedAt, null);
    assert.equal(task.createdAt, task.updatedAt);
    assert.equal(Object.keys(task.toJSON()).length, 10);
    assert.notEqual(task.id, Task.create(input, categories).id);
});
test("rehydration preserves persisted identity and times", () => {
    const task = Task.create(input, categories);
    assert.deepEqual(
        Task.fromJSON(JSON.parse(JSON.stringify(task)), categories).toJSON(),
        task.toJSON()
    );
    assert.throws(() => Task.fromJSON({ title: "Only title" }, categories), ValidationError);
});
test("completion and timestamp invariants", () => {
    const raw = Task.create(input, categories).toJSON();
    assert.throws(() => Task.fromJSON({ ...raw, completed: true }, categories), ValidationError);
    assert.throws(
        () => Task.fromJSON({ ...raw, updatedAt: "2000-01-01T00:00:00.000Z" }, categories),
        ValidationError
    );
    assert.throws(
        () => Task.fromJSON({ ...raw, createdAt: "not a date" }, categories),
        ValidationError
    );
    const done = Task.fromJSON({ ...raw, completed: true, completedAt: raw.updatedAt }, categories);
    assert.equal(done.status, "completed");
});
test("status is derived from local date and completion", () => {
    assert.equal(Task.create({ ...input, dueDate: "2000-01-01" }, categories).status, "overdue");
    assert.equal(Task.create({ ...input, dueDate: localDateKey() }, categories).status, "active");
    assert.equal(Task.create(input, categories).status, "active");
});
test("serialization cannot mutate the underlying snapshot", () => {
    const task = Task.create(input, categories);
    const record = task.toJSON();
    record.title = "Changed";
    assert.equal(task.title, "Review notes");
    assert.throws(() => {
        task.id = "replacement";
    }, TypeError);
});
