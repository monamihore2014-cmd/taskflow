// Run against a dedicated local server, never a production account.
// Isolated browser contexts prevent modification of your real TaskFlow data.
import { chromium, firefox } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { createDefaultData, STORAGE_KEY } from "../js/utils/constants.js";
import { localDateKey } from "../js/utils/dates.js";

import { startQaServer } from "./qa-server.mjs";

let base;
const out = "qa-results/browser";
const pages = ["index.html", "tasks.html", "upcoming.html", "settings.html"];
const widths = [320, 375, 768, 1024, 1440, 1920];
const results = [];
const paths = (name) => new URL(name, base).href;
await mkdir(out, { recursive: true });
const fixture = createDefaultData();
fixture.settings = {
    ...fixture.settings,
    userName: "QA Reviewer",
    showQuote: false,
    showWeather: false
};
fixture.categories.push({ id: "qa-category", name: "QA custom category", isDefault: false });
const now = new Date();
fixture.tasks = Array.from({ length: 220 }, (_, i) => {
    const day = new Date(now);
    day.setDate(day.getDate() + (i % 14) - 4);
    const completed = i % 5 === 0;
    return {
        id: "qa-" + i,
        title: i === 0 ? "Long task " + "x".repeat(90) : "QA task " + i,
        description: "Synthetic audit data",
        category: fixture.categories[i % fixture.categories.length].name,
        priority: ["Low", "Medium", "High"][i % 3],
        dueDate: i % 7 === 0 ? null : localDateKey(day),
        completed,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        completedAt: completed ? now.toISOString() : null
    };
});

async function check(condition, message) {
    if (!condition) throw new Error(message);
}
async function prepare(browser, width, theme) {
    const context = await browser.newContext({
        viewport: { width, height: 900 },
        colorScheme: theme === "light" ? "light" : "dark"
    });
    const data = { ...fixture, settings: { ...fixture.settings, theme } };
    await context.addInitScript(
        ({ key, data }) => {
            if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(data));
        },
        { key: STORAGE_KEY, data }
    );
    return context;
}
async function load(page, filename) {
    await page.goto(paths(filename), { waitUntil: "load" });
    await page.locator(".tf-brand").waitFor({ state: "visible" });
    await page.locator("[data-add-task]:not(:disabled)").first().waitFor({ state: "attached" });
    if (filename === "tasks.html")
        await page.locator("#task-list > tr").first().waitFor({ state: "attached" });
}
async function inspect(browser, browserName, width, theme) {
    const context = await prepare(browser, width, theme);
    try {
        for (const filename of pages) {
            const page = await context.newPage();
            const errors = [];
            page.on("pageerror", (error) => errors.push(error.message));
            const navigations = [];
            page.on("framenavigated", (frame) => {
                if (frame === page.mainFrame()) navigations.push(frame.url());
            });
            const row = {
                browser: browserName,
                width,
                theme,
                page: filename,
                checks: {},
                errors: []
            };
            try {
                const start = performance.now();
                await load(page, filename);
                row.loadAndRenderMs = Math.round(performance.now() - start);
                const expected = theme === "system" ? "dark" : theme;
                row.checks.theme =
                    (await page.locator("html").getAttribute("data-bs-theme")) === expected;
                row.checks.noHorizontalOverflow = await page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth + 1
                );
                row.checks.singleHeading = (await page.locator("h1").count()) === 1;
                row.checks.currentNavigation =
                    (await page.locator('[aria-current="page"]:visible').count()) ===
                    (width >= 992 ? 1 : 0);
                if (filename === "index.html" || filename === "settings.html") {
                    const categoryList = page.locator(
                        filename === "index.html" ? "#dashboard-category-list" : "#category-list"
                    );
                    row.checks.categoryManagement =
                        (await categoryList.getByText("Protected", { exact: true }).count()) ===
                            5 &&
                        (await categoryList
                            .locator('[data-category-action="rename"]:enabled')
                            .count()) === 1 &&
                        (await categoryList
                            .locator('[data-category-action="delete"]:enabled')
                            .count()) === 1;
                }
                if (filename === "tasks.html") {
                    row.checks.rendered220 =
                        (await page.locator("#task-list > tr").count()) === 220;
                    const queryStart = performance.now();
                    await page.locator("#task-search").fill("QA task 219");
                    await page.waitForFunction(
                        () => document.querySelectorAll("#task-list > tr").length === 1
                    );
                    row.searchAndRenderMs = Math.round(performance.now() - queryStart);
                    await page.locator("#task-search").fill("");
                    await page.waitForFunction(
                        () => document.querySelectorAll("#task-list > tr").length === 220
                    );
                    row.checks.searchRestores220 = true;
                    if (width >= 992) {
                        const sidebar = page.locator(".tf-sidebar");
                        const before = await sidebar.boundingBox();
                        await page.evaluate(() => window.scrollTo(0, 1500));
                        const after = await sidebar.boundingBox();
                        row.checks.stickySidebar = Boolean(
                            before && after && Math.abs(before.y - after.y) <= 2
                        );
                        await page.evaluate(() => window.scrollTo(0, 0));
                    }
                }
                if (theme === "system") {
                    await page.emulateMedia({ colorScheme: "light" });
                    await page.waitForFunction(
                        () => document.documentElement.dataset.bsTheme === "light"
                    );
                    await page.emulateMedia({ colorScheme: "dark" });
                    await page.waitForFunction(
                        () => document.documentElement.dataset.bsTheme === "dark"
                    );
                    row.checks.systemChanges = true;
                }
                // axe includes contrast checks where supported by the browser.
                const audit = await new AxeBuilder({ page })
                    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
                    .analyze();
                row.violations = audit.violations.map(({ id, impact, nodes }) => ({
                    id,
                    impact,
                    targets: nodes.map((node) => node.target)
                }));
                row.incomplete = audit.incomplete.map(({ id, nodes }) => ({
                    id,
                    targets: nodes.map((node) => node.target)
                }));
                await page.screenshot({
                    path:
                        out +
                        "/" +
                        [browserName, width, theme, filename.replace(".html", "")].join("-") +
                        ".png"
                });
            } catch (error) {
                row.errors.push(error.message);
            }
            row.navigations = navigations;
            row.checks.stableNavigation = navigations.length === 1;
            row.errors.push(...errors);
            await page.close();
            row.result =
                !row.errors.length &&
                Object.values(row.checks).every(Boolean) &&
                !row.violations?.length
                    ? "PASS"
                    : "FAIL";
            results.push(row);
            console.log(row.result, browserName, width, theme, filename);
            if (row.result === "FAIL") {
                console.error(
                    JSON.stringify({
                        failedChecks: Object.keys(row.checks).filter((key) => !row.checks[key]),
                        errors: row.errors,
                        violations: row.violations
                    })
                );
            }
        }
        const page = await context.newPage();
        const row = {
            browser: browserName,
            width,
            theme,
            page: "tasks.html",
            flow: "keyboard modal and dropdown",
            errors: [],
            navigations: [],
            focusTrace: []
        };
        page.on("pageerror", (error) => row.errors.push(error.message));
        page.on("framenavigated", (frame) => {
            if (frame === page.mainFrame()) row.navigations.push(frame.url());
        });
        try {
            await page.bringToFront();
            await load(page, "tasks.html");
            if (width < 992) {
                const menu = page.locator(".tf-menu-toggle");
                await menu.focus();
                await page.keyboard.press("Enter");
            }
            const appearance = page.locator(".tf-theme-menu button");
            await appearance.focus();
            await page.keyboard.press("Enter");
            await page.locator("#tf-appearance-options.show").waitFor({ state: "visible" });
            await page.keyboard.press("Escape");
            await check(
                await appearance.evaluate((el) => el === document.activeElement),
                "Appearance focus not restored"
            );
            if (width < 992) await page.keyboard.press("Escape");
            const add = page.locator("[data-add-task]:visible:not(:disabled)").first();
            await add.focus();
            await page.keyboard.press("Enter");
            const dialog = page.locator("#tf-task-dialog");
            await dialog.waitFor({ state: "visible" });
            await page.waitForFunction(() => document.activeElement.id === "tf-task-title");
            for (const key of ["Tab", "Shift+Tab"]) {
                for (let i = 0; i < 12; i++) {
                    await page.keyboard.press(key);
                    const focus = await dialog.evaluate((el) => ({
                        inside: el.contains(document.activeElement),
                        tag: document.activeElement?.tagName,
                        id: document.activeElement?.id,
                        documentFocused: document.hasFocus()
                    }));
                    row.focusTrace.push({ key, step: i + 1, ...focus });
                    await check(focus.inside, "Modal focus escaped: " + key + " step " + (i + 1));
                }
            }
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "hidden" });
            await check(
                await add.evaluate((el) => el === document.activeElement),
                "Add Task focus not restored"
            );
            await check(row.navigations.length === 1, "Unexpected document navigation");
            await check(!row.errors.length, "Page JavaScript errors");
            row.result = "PASS";
        } catch (error) {
            row.result = "FAIL";
            row.error = error.message;
        }
        await page.close();
        results.push(row);
        console.log(row.result, browserName, width, theme, row.flow, row.error ?? "");
    } finally {
        await context.close();
    }
}
const server = await startQaServer();
base = server.base;
console.log("QA server:", base);
try {
    for (const [name, engine] of [
        ["chromium", chromium],
        ["firefox", firefox]
    ]) {
        let browser;
        try {
            browser = await engine.launch({ headless: true });
        } catch (error) {
            results.push({ browser: name, result: "BLOCKED", error: error.message });
            continue;
        }
        try {
            for (const width of widths)
                for (const theme of ["light", "dark", "system"]) {
                    await inspect(browser, name, width, theme);
                }
        } finally {
            await browser.close();
        }
    }
} finally {
    await server.close();
}
await writeFile(out + "/results.json", JSON.stringify(results, null, 2));
console.log("Results: " + out + "/results.json");
console.log(
    "Summary:",
    results.reduce((counts, row) => {
        counts[row.result] = (counts[row.result] ?? 0) + 1;
        return counts;
    }, {})
);
if (results.some((row) => row.result !== "PASS")) process.exitCode = 1;
