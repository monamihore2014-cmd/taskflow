import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { renderDashboard } from "../js/ui/dashboard-renderer.js";
import { createDefaultData } from "../js/utils/constants.js";
import { localDateKey } from "../js/utils/dates.js";

test("Dashboard switches compact layout with today's task count, recovery and widget preferences", () => {
    const dom = new JSDOM(readFileSync(new URL("../index.html", import.meta.url), "utf8"));
    const old = globalThis.document;
    globalThis.document = dom.window.document;
    try {
        const { categories, settings } = createDefaultData();
        const now = new Date(2026, 11, 27, 12);
        const task = {
            id: "today",
            title: "Today task",
            category: "Work",
            priority: "Medium",
            dueDate: localDateKey(now),
            completed: false
        };
        const grid = document.querySelector(".tf-dashboard-grid");
        const empty = document.getElementById("dashboard-today-empty");
        const widgets = document.getElementById("dashboard-widgets");
        function render(tasks, flags = {}, recoveryRequired = false) {
            renderDashboard({
                tasks,
                categories,
                settings: { ...settings, showQuote: true, showWeather: true, ...flags },
                recoveryRequired,
                now
            });
        }
        render([]);
        assert.ok(grid.classList.contains("tf-today-empty"));
        assert.equal(empty.hidden, false);
        assert.equal(widgets.hidden, false);

        render([task]);
        assert.equal(grid.classList.contains("tf-today-empty"), false);
        assert.equal(empty.hidden, true);
        assert.equal(document.querySelectorAll("#dashboard-today-list > li").length, 1);

        render([{ ...task, completed: true, completedAt: now.toISOString() }]);
        assert.ok(grid.classList.contains("tf-today-empty"));
        assert.equal(document.querySelectorAll("#dashboard-recent-list > li").length, 1);

        render([], { showQuote: false });
        assert.ok(grid.classList.contains("tf-today-empty"));
        assert.equal(document.getElementById("dashboard-quote").hidden, true);
        assert.equal(document.getElementById("dashboard-weather").hidden, false);

        render([], { showQuote: false, showWeather: false });
        assert.ok(grid.classList.contains("tf-no-widgets"));
        assert.equal(widgets.hidden, true);

        render([task], {}, true);
        assert.ok(grid.classList.contains("tf-today-empty"));
        assert.equal(empty.textContent, "Saved task data is unavailable.");

        render([task]);
        assert.equal(grid.classList.contains("tf-no-widgets"), false);
        assert.equal(grid.classList.contains("tf-today-empty"), false);
    } finally {
        if (old === undefined) delete globalThis.document;
        else globalThis.document = old;
        dom.window.close();
    }
});

test("Dashboard previews five tasks; View all is conditional and targets the correct filtered view", () => {
    const dom = new JSDOM(readFileSync(new URL("../index.html", import.meta.url), "utf8"));
    const old = globalThis.document;
    globalThis.document = dom.window.document;
    try {
        const { categories, settings } = createDefaultData();
        const now = new Date(2026, 11, 27, 12);
        const make = (n, completed) =>
            Array.from({ length: n }, (_, i) => ({
                id: (completed ? "done-" : "today-") + i,
                title: "Task " + i,
                category: "Work",
                priority: "High",
                dueDate: localDateKey(now),
                completed,
                completedAt: completed ? new Date(now.getTime() + i * 1000).toISOString() : null
            }));
        const byId = (id) => document.getElementById(id);
        function render(today, recent, recoveryRequired = false) {
            renderDashboard({
                tasks: [...make(today, false), ...make(recent, true)],
                categories,
                settings,
                recoveryRequired,
                now
            });
        }
        render(7, 12);
        assert.equal(byId("dashboard-today-list").children.length, 5);
        assert.equal(byId("dashboard-recent-list").children.length, 5);
        assert.equal(byId("today-heading").textContent, "Today's Tasks (7)");
        assert.equal(
            byId("dashboard-today-preview-count").textContent,
            "Showing 5 of 7 tasks due today"
        );
        assert.equal(
            byId("dashboard-recent-preview-count").textContent,
            "Showing 5 of 12 completed tasks"
        );
        assert.equal(
            byId("dashboard-recent-list").querySelector("input").dataset.dashboardTask,
            "done-11"
        );
        assert.equal(
            byId("dashboard-today-view-all").getAttribute("href"),
            "./tasks.html?view=today"
        );
        assert.equal(
            byId("dashboard-recent-view-all").getAttribute("href"),
            "./tasks.html?view=completed"
        );
        for (const name of ["today", "recent"])
            assert.equal(byId("dashboard-" + name + "-view-all").hidden, false);
        for (const count of [5, 1, 0]) {
            render(count, count);
            for (const name of ["today", "recent"]) {
                assert.equal(byId("dashboard-" + name + "-view-all").hidden, true);
                assert.equal(byId("dashboard-" + name + "-preview-count").hidden, true);
            }
        }
        render(8, 8, true);
        for (const name of ["today", "recent"])
            assert.equal(byId("dashboard-" + name + "-view-all").hidden, true);
    } finally {
        if (old === undefined) delete globalThis.document;
        else globalThis.document = old;
        dom.window.close();
    }
});
