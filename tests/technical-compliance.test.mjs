import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { renderLayout, syncHeaderProfile } from "../js/ui/layout.js";
import { createFeedback } from "../js/ui/feedback.js";
import { createThemeController } from "../js/ui/theme.js";

const css = readFileSync(new URL("../css/style.css", import.meta.url), "utf8");
function tokens(theme) {
    const start = css.indexOf('[data-bs-theme="' + theme + '"]');
    const end = css.indexOf("}", start);
    return Object.fromEntries(
        [...css.slice(start, end).matchAll(/--tf-([\w-]+):\s*(#[\da-f]{6})\b/gi)].map(
            ([, key, value]) => [key, value]
        )
    );
}
function luminance(hex) {
    return [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
}
function contrast(a, b) {
    const levels = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (levels[0] + 0.05) / (levels[1] + 0.05);
}
for (const theme of ["light", "dark"]) {
    test(
        theme +
            " palette: normal text and semantic badge contrast >= 4.5, control borders/focus >= 3",
        () => {
            const t = tokens(theme);
            const pairs = [];
            for (const foreground of ["text", "muted", "link", "success", "danger"]) {
                for (const bg of ["surface", "bg"]) pairs.push([foreground, bg, 4.5]);
            }
            for (const foreground of ["control-border", "focus"]) {
                for (const bg of ["surface", "bg"]) pairs.push([foreground, bg, 3]);
            }
            for (const badge of ["blue", "green", "red", "amber", "purple", "pink", "neutral"]) {
                pairs.push([badge + "-text", badge + "-bg", 4.5]);
            }
            for (const [a, b, min] of pairs) {
                const ratio = contrast(t[a], t[b]);
                assert.ok(
                    ratio >= min,
                    a + " on " + b + " = " + ratio.toFixed(2) + " (requires " + min + ")"
                );
            }
            assert.ok(contrast("#ffffff", "#0054db") >= 4.5);
        }
    );
}
test("layout uses actual Bootstrap dropdown, updates radio choice and restores Escape focus", () => {
    const dom = new JSDOM(
        '<div id="app-header"></div><div id="app-sidebar"></div><div id="app-mobile-action"></div><div id="app-footer"></div>',
        { url: "https://taskflow.test", runScripts: "outside-only" }
    );
    const { window } = dom;
    const old = {
        window: globalThis.window,
        document: globalThis.document,
        bootstrap: globalThis.bootstrap
    };
    try {
        window.matchMedia = () => ({
            matches: true,
            addEventListener() {},
            removeEventListener() {}
        });
        window.eval(
            readFileSync(
                new URL(import.meta.resolve("bootstrap/dist/js/bootstrap.bundle.min.js")),
                "utf8"
            )
        );
        Object.assign(globalThis, {
            window,
            document: window.document,
            bootstrap: window.bootstrap
        });
        let preference = "light";
        renderLayout({
            activePage: "tasks",
            preference,
            onThemeChange(next) {
                preference = next;
                return next;
            }
        });
        for (const [userName, initials] of [
            ["QA Reviewer", "QR"],
            ["Monami", "M"],
            ["", "TF"]
        ]) {
            syncHeaderProfile({ userName });
            const profile = document.querySelector("[data-profile-initials]");
            assert.equal(profile.textContent, initials);
            assert.equal(
                profile.closest("a").getAttribute("aria-label"),
                initials + " Profile settings"
            );
        }
        const trigger = document.querySelector(".tf-theme-menu button");
        const menu = document.querySelector(".tf-theme-options");
        trigger.click();
        assert.equal(trigger.getAttribute("aria-expanded"), "true");
        assert.ok(menu.classList.contains("show"));
        document.querySelector("#app-theme-dark").click();
        assert.equal(preference, "dark");
        assert.equal(document.querySelector("#app-theme-dark").checked, true);
        assert.ok(menu.classList.contains("show"));
        document
            .querySelector("#app-theme-dark")
            .dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        assert.equal(trigger.getAttribute("aria-expanded"), "false");
        assert.equal(menu.classList.contains("show"), false);
        assert.equal(document.activeElement, trigger);
        // Toast uses actual Bootstrap JS with a persistent notification.
        const feedback = createFeedback();
        feedback.success("Saved");
        const toast = document.querySelector(".toast");
        assert.ok(window.bootstrap.Toast.getInstance(toast));
        assert.ok(toast.classList.contains("show"));
        toast.querySelector(".btn-close").click();
        assert.equal(document.querySelector(".toast"), null);

        assert.equal(
            document.querySelector(".tf-sidebar [aria-current=page]").textContent.trim(),
            "Tasks"
        );
    } finally {
        dom.window.close();
        for (const [key, value] of Object.entries(old)) {
            if (value === undefined) delete globalThis[key];
            else globalThis[key] = value;
        }
    }
});
test("system mode responds to media changes but explicit preferences remain fixed", () => {
    let handler;
    const root = {
        theme: null,
        setAttribute(name, value) {
            this.theme = value;
        }
    };
    const mediaQuery = {
        matches: false,
        addEventListener(type, fn) {
            handler = fn;
        },
        removeEventListener() {}
    };
    const controller = createThemeController({ root, mediaQuery, initialPreference: "system" });
    assert.equal(root.theme, "light");
    mediaQuery.matches = true;
    handler();
    assert.equal(root.theme, "dark");
    controller.setPreference("light");
    handler();
    assert.equal(root.theme, "light");
    controller.destroy();
});

test("220 Tasks render once, retain row identity, and rerender filtered results in the DOM", async (t) => {
    const { renderTaskList } = await import("../js/ui/task-renderer.js");
    const { queryTasks } = await import("../js/utils/task-query.js");
    const dom = new JSDOM(readFileSync(new URL("../tasks.html", import.meta.url), "utf8"));
    const old = globalThis.document;
    globalThis.document = dom.window.document;
    try {
        const byId = (id) => document.getElementById(id);
        const elements = {
            list: byId("task-list"),
            tableContainer: byId("task-table-container"),
            emptyState: byId("task-empty-state"),
            emptyTitle: byId("task-empty-title"),
            emptyMessage: byId("task-empty-message"),
            emptyAdd: byId("task-empty-add"),
            emptyClear: byId("task-empty-clear"),
            result: byId("task-result-count")
        };
        const now = new Date().toISOString();
        const tasks = Array.from({ length: 220 }, (_, i) => ({
            id: "qa-" + i,
            title: "QA task " + i,
            description: "Test",
            category: "Work",
            priority: "Medium",
            dueDate: null,
            completed: false,
            completedAt: null,
            createdAt: now,
            updatedAt: now,
            status: "active"
        }));
        const start = performance.now();
        renderTaskList(elements, tasks);
        const duration = performance.now() - start;
        assert.equal(elements.list.children.length, 220);
        const retained = elements.list.querySelector('[data-task-id="qa-219"]');
        assert.ok(retained);
        renderTaskList(elements, tasks);
        assert.equal(elements.list.querySelector('[data-task-id="qa-219"]'), retained);
        const matching = queryTasks(tasks, { search: "QA task 219" });
        renderTaskList(elements, matching, { totalCount: tasks.length });
        assert.equal(elements.list.children.length, 1);
        assert.equal(elements.list.firstElementChild, retained);
        assert.equal(elements.result.textContent, "Showing 1 of 220 tasks");
        t.diagnostic(
            "Initial 220-row jsdom render: " + duration.toFixed(1) + " ms (not browser paint)"
        );
    } finally {
        dom.window.close();
        if (old === undefined) delete globalThis.document;
        else globalThis.document = old;
    }
});
