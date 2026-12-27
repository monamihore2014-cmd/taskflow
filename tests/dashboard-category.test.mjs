import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { AppState } from "../js/services/app-state.js";
import { StorageService } from "../js/services/storage-service.js";
import {
    bindCategoryActions,
    bindCategoryCreation,
    bindCategorySettings
} from "../js/ui/category-settings.js";
import { renderDashboard } from "../js/ui/dashboard-renderer.js";

function setup(filename = "index.html", initial = null) {
    const dom = new JSDOM(readFileSync(new URL("../" + filename, import.meta.url), "utf8"));
    const root = dom.window.document;
    let raw = initial;
    let fail = false;
    const storage = new StorageService({
        getItem: () => raw,
        setItem: (_key, value) => {
            if (fail) throw new Error("quota");
            raw = value;
        }
    });
    const state = new AppState(storage);
    const messages = { success: [], error: [] };
    const feedback = {
        success: (message) => messages.success.push(message),
        error: (message) => messages.error.push(message)
    };
    const input = root.getElementById("new-category-name");
    const form = root.getElementById("category-form");
    const error = root.getElementById("new-category-error");
    const unbind =
        filename === "settings.html"
            ? bindCategorySettings({ state, feedback, root, Modal: null })
            : bindCategoryCreation({ state, feedback, root });
    return {
        root,
        state,
        storage,
        messages,
        input,
        error,
        failWrites() {
            fail = true;
        },
        submit(value) {
            input.value = value;
            input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
            form.dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
        },
        close() {
            unbind();
            dom.window.close();
        }
    };
}

test("Dashboard can create a category when there are no tasks; card updates and persistence is shared", () => {
    const f = setup();
    const previous = globalThis.document;
    globalThis.document = f.root;
    const render = () =>
        renderDashboard({
            ...f.state.getSnapshot(),
            recoveryRequired: f.state.recoveryRequired
        });
    const unsubscribe = f.state.subscribe(render);
    try {
        render();
        assert.equal(f.root.querySelectorAll("#dashboard-category-list > li").length, 5);
        f.submit("  Projects  ");
        const rows = f.root.querySelectorAll("#dashboard-category-list > li");
        assert.equal(rows.length, 6);
        assert.equal(rows[5].querySelector(".badge").textContent, "Projects");
        assert.equal(rows[5].querySelector(".tf-breakdown-count").textContent, "0");
        assert.equal(rows[5].querySelector("progress").value, 0);
        assert.equal(f.input.value, "");
        assert.equal(f.root.activeElement, f.input);
        assert.equal(f.messages.success.length, 1);
        const reloaded = new AppState(f.storage);
        assert.equal(reloaded.getCategories().at(-1).name, "Projects");
        assert.equal(reloaded.getTasks().length, 0);
    } finally {
        unsubscribe();
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
        f.close();
    }
});

test("Dashboard category form rejects duplicates, invalid names and failed writes without losing input", () => {
    const f = setup();
    try {
        const before = f.state.getSnapshot();
        f.submit(" work ");
        assert.equal(f.input.getAttribute("aria-invalid"), "true");
        assert.match(f.error.textContent, /already exists/i);
        f.submit("A");
        assert.equal(f.error.hidden, false);
        f.failWrites();
        f.submit("Projects");
        assert.equal(f.input.value, "Projects");
        assert.equal(f.messages.error.length, 1);
        assert.deepEqual(f.state.getSnapshot(), before);
        assert.equal(f.messages.success.length, 0);
    } finally {
        f.close();
    }
});

test("Settings creation uses the same form and updates its existing management list", () => {
    const f = setup("settings.html");
    try {
        f.submit("Projects");
        assert.equal(f.root.querySelectorAll("#category-list > li").length, 6);
        assert.match(
            f.root.querySelector("#category-list > li:last-child").textContent,
            /Projects/
        );
        assert.equal(f.messages.success.length, 1);
    } finally {
        f.close();
    }
});

test("Dashboard category creation is disabled and guarded while recovery is required", () => {
    const f = setup("index.html", "invalid-json");
    try {
        assert.equal(f.state.recoveryRequired, true);
        assert.equal(f.root.getElementById("category-fields").disabled, true);
        f.submit("Projects");
        assert.equal(f.state.getCategories().length, 5);
        assert.equal(f.messages.success.length, 0);
    } finally {
        f.close();
    }
});

// Simulate Bootstrap's modal lifecycle while exercising the real shared dialog,
// AppState and dashboard renderer. Browser focus trapping is verified separately.
class TestModal {
    constructor(element) {
        this.element = element;
    }
    show() {
        this.element.classList.add("show");
        this.element.dispatchEvent(
            new this.element.ownerDocument.defaultView.Event("shown.bs.modal")
        );
    }
    hide() {
        this.element.classList.remove("show");
        this.element.dispatchEvent(
            new this.element.ownerDocument.defaultView.Event("hidden.bs.modal")
        );
    }
}

test("Dashboard protects the five defaults and renders accessible custom category actions", () => {
    const f = setup();
    const previous = globalThis.document;
    globalThis.document = f.root;
    try {
        const custom = f.state.createCategory("Projects");
        renderDashboard({ ...f.state.getSnapshot(), categoryActionsEnabled: true });
        const rows = [...f.root.querySelectorAll("#dashboard-category-list > li")];
        for (const row of rows.slice(0, 5)) {
            assert.ok(row.querySelector(".bi-lock"));
            assert.match(
                row.querySelector(".tf-dashboard-category-controls").textContent,
                /Protected/
            );
            assert.equal(row.querySelectorAll("button").length, 0);
        }
        const actions = [...rows[5].querySelectorAll("button")];
        assert.equal(actions.length, 2);
        assert.deepEqual(
            actions.map((el) => el.dataset.categoryAction),
            ["rename", "delete"]
        );
        assert.ok(actions.every((el) => el.dataset.categoryId === custom.id && !el.disabled));
        assert.equal(actions[0].getAttribute("aria-label"), "Rename category Projects");
        assert.equal(actions[1].getAttribute("aria-label"), "Delete category Projects");
        renderDashboard({ ...f.state.getSnapshot(), categoryActionsEnabled: false });
        assert.ok(
            [...f.root.querySelectorAll("[data-category-action]")].every((el) => el.disabled)
        );
    } finally {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
        f.close();
    }
});

test("Dashboard rename and delete share Settings dialogs, preserve tasks, validate and restore focus", () => {
    const f = setup();
    const previous = globalThis.document;
    globalThis.document = f.root;
    const list = f.root.getElementById("dashboard-category-list");
    const unbind = bindCategoryActions({
        root: f.root,
        list,
        state: f.state,
        feedback: {
            success: (message) => f.messages.success.push(message),
            error: (message) => f.messages.error.push(message)
        },
        Modal: TestModal
    });
    const render = () =>
        renderDashboard({ ...f.state.getSnapshot(), categoryActionsEnabled: true });
    const unsubscribe = f.state.subscribe(render);
    const action = (name) => list.querySelector('[data-category-action="' + name + '"]');
    const dialog = f.root.getElementById("tf-category-dialog");
    try {
        const category = f.state.createCategory("Projects");
        const task = f.state.createTask({
            title: "Finish capstone",
            category: category.name,
            priority: "High",
            dueDate: null
        });
        action("rename").click();
        const input = dialog.querySelector("input");
        const form = dialog.querySelector("form");
        const submit = () =>
            form.dispatchEvent(
                new f.root.defaultView.Event("submit", { bubbles: true, cancelable: true })
            );
        assert.equal(f.root.activeElement, input);
        input.value = "work";
        submit();
        assert.equal(input.getAttribute("aria-invalid"), "true");
        assert.ok(dialog.classList.contains("show"));
        input.value = "Capstone";
        submit();
        assert.equal(f.state.getTask(task.id).category, "Capstone");
        assert.equal(f.state.getCategories().at(-1).id, category.id);
        assert.equal(action("rename").getAttribute("aria-label"), "Rename category Capstone");
        assert.equal(f.root.activeElement, action("rename"));
        action("delete").click();
        assert.match(
            dialog.querySelector(".modal-body").textContent,
            /1 task will be moved to Other/
        );
        assert.equal(f.root.activeElement.textContent, "Cancel");
        f.root.activeElement.click();
        assert.equal(f.state.getTask(task.id).category, "Capstone");
        assert.equal(f.root.activeElement, action("delete"));
        action("delete").click();
        dialog.querySelector(".btn-danger").click();
        assert.equal(f.state.getTask(task.id).category, "Other");
        assert.equal(f.state.getTasks().length, 1);
        assert.equal(f.state.getCategories().length, 5);
        assert.equal(list.querySelectorAll("[data-category-action]").length, 0);
        assert.equal(f.root.activeElement, f.input);
        assert.equal(new AppState(f.storage).getTask(task.id).category, "Other");
    } finally {
        unsubscribe();
        unbind();
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
        f.close();
    }
});
