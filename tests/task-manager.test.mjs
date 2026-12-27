import test from "node:test";
import assert from "node:assert/strict";
import { Task } from "../js/models/task.js";
import { TaskManager } from "../js/models/task-manager.js";
import { createDefaultData } from "../js/utils/constants.js";
import { ValidationError } from "../js/utils/validation.js";

const categories = createDefaultData().categories;
const input = { title: "Review notes", category: "Study" };
const empty = () => new TaskManager([], categories);
const created = () => empty().create(input);

test("new collection and creation do not mutate the source", () => {
    const initial = empty();
    const { manager, task } = initial.create(input);
    assert.equal(initial.getAll().length, 0);
    assert.equal(manager.getAll().length, 1);
    assert.equal(manager.getById(task.id), task);
    assert.equal(task.completed, false);
});

test("retrieves missing IDs as null; commands reject missing IDs", () => {
    const manager = empty();
    assert.equal(manager.getById("unknown"), null);
    for (const command of [
        () => manager.update("unknown", { title: "New title" }),
        () => manager.remove("unknown"),
        () => manager.complete("unknown"),
        () => manager.reopen("unknown")
    ])
        assert.throws(command, ValidationError);
});

test("rehydrates stored records and rejects duplicate identifiers", () => {
    const { task } = created();
    const raw = task.toJSON();
    const manager = new TaskManager([raw], categories);
    assert.ok(manager.getById(task.id) instanceof Task);
    assert.throws(() => new TaskManager([raw, raw], categories), ValidationError);
});

test("edits preserve identity, creation timestamp and source snapshot", () => {
    const { manager, task } = created();
    const result = manager.update(task.id, { title: "  Edit notes  ", priority: "High" });
    assert.notEqual(result.manager, manager);
    assert.equal(result.task.title, "Edit notes");
    assert.equal(result.task.priority, "High");
    assert.equal(result.task.id, task.id);
    assert.equal(result.task.createdAt, task.createdAt);
    assert.ok(Date.parse(result.task.updatedAt) >= Date.parse(task.updatedAt));
    assert.equal(manager.getById(task.id).title, "Review notes");
});

test("normalization and empty updates preserve timestamps and collection", () => {
    const { manager, task } = created();
    for (const changes of [{}, { title: "  Review notes  " }]) {
        const result = manager.update(task.id, changes);
        assert.equal(result.manager, manager);
        assert.equal(result.task.updatedAt, task.updatedAt);
    }
});

test("invalid edits and protected fields never change the collection", () => {
    const { manager, task } = created();
    const initial = manager.toJSON();
    for (const changes of [
        { title: "x" },
        { category: "Unknown" },
        { priority: "Urgent" },
        { dueDate: "2026-02-30" },
        { title: undefined },
        { id: "new-id" },
        { completed: true },
        { createdAt: task.createdAt },
        { updatedAt: task.updatedAt },
        { completedAt: null }
    ]) {
        assert.throws(() => manager.update(task.id, changes), ValidationError);
        assert.deepEqual(manager.toJSON(), initial);
    }
});

test("deletion returns a new collection and the removed task", () => {
    const { manager, task } = created();
    const result = manager.remove(task.id);
    assert.equal(result.task.id, task.id);
    assert.equal(result.manager.getById(task.id), null);
    assert.equal(manager.getAll().length, 1);
});

test("completion sets completion time and is idempotent", () => {
    const { manager, task } = created();
    const result = manager.complete(task.id);
    assert.equal(result.task.completed, true);
    assert.equal(result.task.completedAt, result.task.updatedAt);
    assert.equal(result.task.status, "completed");
    assert.equal(task.completed, false);
    assert.equal(result.manager.complete(task.id).manager, result.manager);
});

test("reopening clears completion time and derives status again", () => {
    const first = empty().create({ ...input, dueDate: "2000-01-01" });
    const done = first.manager.complete(first.task.id);
    const reopened = done.manager.reopen(first.task.id);
    assert.equal(reopened.task.completed, false);
    assert.equal(reopened.task.completedAt, null);
    assert.equal(reopened.task.status, "overdue");
    assert.equal(done.task.completed, true);
    assert.equal(reopened.manager.reopen(first.task.id).manager, reopened.manager);
});

test("clearing a form due date maps to null", () => {
    const { manager, task } = empty().create({ ...input, dueDate: "2028-02-29" });
    const result = manager.update(task.id, { dueDate: "" });
    assert.equal(result.task.dueDate, null);
    assert.equal(task.dueDate, "2028-02-29");
});

test("snapshots are insulated from array, record and category mutations", () => {
    const sourceCategories = categories.map((category) => ({ ...category }));
    const { task } = created();
    const raw = task.toJSON();
    const manager = new TaskManager([raw], sourceCategories);
    raw.title = "Changed";
    manager.getAll().pop();
    manager.toJSON()[0].title = "Changed";
    sourceCategories.find((category) => category.name === "Study").name = "Changed";
    assert.equal(manager.getAll().length, 1);
    assert.equal(manager.getById(task.id).title, "Review notes");
    assert.equal(manager.create(input).task.category, "Study");
    assert.throws(
        () => Object.defineProperty(manager.getById(task.id), "title", { value: "Changed" }),
        TypeError
    );
});

test("older system clock cannot cause inconsistent timestamps", () => {
    const raw = created().task.toJSON();
    raw.updatedAt = "2099-01-01T00:00:00.000Z";
    const manager = new TaskManager([raw], categories);
    const result = manager.complete(raw.id);
    assert.equal(result.task.updatedAt, raw.updatedAt);
    assert.equal(result.task.completedAt, raw.updatedAt);
});

test("editing a completed task preserves its completion time", () => {
    const { manager, task } = created();
    const done = manager.complete(task.id);
    const edited = done.manager.update(task.id, { description: "More details" });
    assert.equal(edited.task.completed, true);
    assert.equal(edited.task.completedAt, done.task.completedAt);
    assert.equal(edited.task.description, "More details");
});

test("category validation uses actual custom categories", () => {
    const manager = new TaskManager([], [...categories, { name: "Projects" }]);
    const result = manager.create({ ...input, category: "Projects" });
    assert.equal(result.task.category, "Projects");
});
