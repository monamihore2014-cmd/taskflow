import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { readFileSync } from "node:fs";
import { createTaskDialogs } from "../js/ui/task-form.js";
import { renderWidget } from "../js/ui/dashboard-widgets.js";
import { FALLBACK_QUOTE } from "../js/services/quote-service.js";
import { createDefaultData } from "../js/utils/constants.js";

function withDom(markup, run) {
    const dom = new JSDOM(markup, { url: "https://taskflow.test", runScripts: "outside-only" });
    const old = { window: globalThis.window, document: globalThis.document };
    Object.assign(globalThis, { window: dom.window, document: dom.window.document });
    try {
        // jsdom has no layout; emulate visible element rectangles for this DOM-only test.
        dom.window.HTMLElement.prototype.getClientRects = function () {
            return this.closest("[hidden]") ? [] : [{}];
        };
        run(dom.window);
    } finally {
        dom.window.close();
        for (const [key, value] of Object.entries(old)) {
            if (value === undefined) delete globalThis[key];
            else globalThis[key] = value;
        }
    }
}

test("shared Bootstrap modal explicitly wraps forward and reverse tab boundaries and restores focus", () => {
    withDom('<button id="add" data-add-task>Add Task</button>', (window) => {
        window.eval(
            readFileSync(
                new URL(import.meta.resolve("bootstrap/dist/js/bootstrap.bundle.min.js")),
                "utf8"
            )
        );
        const state = {
            getCategories: () => createDefaultData().categories,
            recoveryRequired: false
        };
        const dialogs = createTaskDialogs({ state, feedback: {}, Modal: window.bootstrap.Modal });
        const add = document.getElementById("add");
        add.focus();
        dialogs.openAdd(add);
        const dialog = document.getElementById("tf-task-dialog");
        const first = dialog.querySelector(".btn-close");
        const last = dialog.querySelector('button[type="submit"]');
        assert.equal(document.activeElement.id, "tf-task-title");
        function tab(element, shiftKey) {
            element.focus();
            const event = new window.KeyboardEvent("keydown", {
                key: "Tab",
                shiftKey,
                bubbles: true,
                cancelable: true
            });
            element.dispatchEvent(event);
            assert.ok(event.defaultPrevented);
        }
        tab(last, false);
        assert.equal(document.activeElement, first);
        tab(first, true);
        assert.equal(document.activeElement, last);
        last.disabled = true;
        const cancel = dialog.querySelector(".modal-footer button");
        tab(cancel, false);
        assert.equal(document.activeElement, first);
        window.bootstrap.Modal.getInstance(dialog).hide();
        assert.equal(document.activeElement, add);
    });
});

test("quote initially shows an honestly labeled built-in quote and updates to the API value", () => {
    withDom(readFileSync(new URL("../index.html", import.meta.url), "utf8"), () => {
        const settings = createDefaultData().settings;
        renderWidget("quote", { status: "loading", preserve: false }, settings);
        const byId = (name) => document.getElementById("dashboard-" + name);
        assert.equal(byId("quote-body").hidden, false);
        assert.equal(byId("quote-text").textContent, FALLBACK_QUOTE.quote);
        assert.match(byId("quote-status").textContent, /built-in/);
        assert.equal(byId("quote-source").hidden, true);
        renderWidget(
            "quote",
            { status: "ready", value: { quote: "API quote", author: "Author" } },
            settings
        );
        assert.equal(byId("quote-text").textContent, "API quote");
        assert.equal(byId("quote-source").hidden, false);
        assert.equal(byId("quote-status").textContent, "Daily quote");
    });
});
