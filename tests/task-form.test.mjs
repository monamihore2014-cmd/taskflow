import test from "node:test";
import assert from "node:assert/strict";
import { validateTaskForm } from "../js/ui/task-form.js";
import { createDefaultData } from "../js/utils/constants.js";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";

const categories = createDefaultData().categories;
const valid = {
    title: "  Review project  ",
    description: "  Notes  ",
    category: "Study",
    priority: "Medium",
    dueDate: ""
};

test("valid form input is normalized with an optional empty due date", () => {
    assert.deepEqual(validateTaskForm(valid, categories), {
        values: { ...valid, title: "Review project", description: "Notes", dueDate: null },
        errors: {}
    });
});

test("collects all field errors rather than stopping at the first error", () => {
    const { errors } = validateTaskForm(
        {
            title: "  ",
            description: "x".repeat(501),
            category: "",
            priority: "Urgent",
            dueDate: "2026-02-30"
        },
        categories
    );
    assert.deepEqual(Object.keys(errors), [
        "title",
        "description",
        "category",
        "priority",
        "dueDate"
    ]);
});

test("accepts a valid leap day and rejects an impossible date", () => {
    const good = validateTaskForm({ ...valid, dueDate: "2028-02-29" }, categories);
    assert.deepEqual(good.errors, {});
    assert.equal(good.values.dueDate, "2028-02-29");
    assert.ok(validateTaskForm({ ...valid, dueDate: "2027-02-29" }, categories).errors.dueDate);
});

test("category validation uses the current application categories", () => {
    const data = { ...valid, category: "Projects" };
    assert.ok(validateTaskForm(data, categories).errors.category);
    assert.deepEqual(validateTaskForm(data, [...categories, { name: "Projects" }]).errors, {});
});

test("editing to an empty due date clears it and retains task identity", () => {
    let raw = null;
    const storage = new StorageService({
        getItem: () => raw,
        setItem: (_, value) => {
            raw = value;
        }
    });
    const state = new AppState(storage);
    const created = state.createTask(
        validateTaskForm({ ...valid, dueDate: "2027-01-01" }, categories).values
    );
    const updated = state.updateTask(created.id, validateTaskForm(valid, categories).values);
    assert.equal(updated.id, created.id);
    assert.equal(updated.dueDate, null);
    assert.equal(new AppState(storage).getTask(created.id).dueDate, null);
});

test("form validation does not add a task or mutate its source input", () => {
    const input = Object.freeze({ ...valid, title: "x" });
    const result = validateTaskForm(input, categories);
    assert.ok(result.errors.title);
    assert.equal(input.title, "x");
    assert.equal(Object.hasOwn(result.values, "title"), false);
});
