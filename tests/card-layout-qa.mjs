// Isolated browser checks for the release card-height regression.
// Start Live Server before running: node scripts/card-layout-qa.mjs
import { chromium, firefox } from "@playwright/test";
import { createDefaultData, STORAGE_KEY } from "../js/utils/constants.js";
import { localDateKey } from "../js/utils/dates.js";

const base = process.env.TASKFLOW_QA_URL ?? "http://127.0.0.1:5500/";
function check(condition, message) {
    if (!condition) throw new Error(message);
}
async function verify(page, width, theme) {
    const fixture = createDefaultData();
    fixture.settings = { ...fixture.settings, theme };
    fixture.tasks = [
        {
            id: "layout-qa",
            title: "Undated layout test task",
            description: "",
            category: "Work",
            priority: "Medium",
            dueDate: null,
            completed: false,
            completedAt: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        }
    ];
    await page.addInitScript(
        ({ key, fixture }) => {
            if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(fixture));
        },
        { key: STORAGE_KEY, fixture }
    );

    async function load(filename) {
        await page.goto(new URL(filename, base).href);
        await page.locator(".tf-brand").waitFor({ state: "visible" });
    }
    async function updateData(data) {
        await page.evaluate(({ key, data }) => localStorage.setItem(key, JSON.stringify(data)), {
            key: STORAGE_KEY,
            data
        });
        await page.reload();
    }

    await load("index.html");
    const grid = page.locator(".tf-dashboard-grid");
    const today = page.locator(".tf-dashboard-today");
    const empty = page.locator("#dashboard-today-empty");
    const quote = page.locator("#dashboard-quote");
    const weather = page.locator("#dashboard-weather");
    await empty.waitFor({ state: "visible" });
    check(
        await grid.evaluate((el) => el.classList.contains("tf-today-empty")),
        "Missing compact layout"
    );
    check(
        await today.evaluate((el) => {
            const text = el.querySelector("#dashboard-today-empty").getBoundingClientRect();
            return (
                el.getBoundingClientRect().bottom - text.bottom <=
                parseFloat(getComputedStyle(el).paddingBottom) + 3
            );
        }),
        "Empty Today card has excess internal space"
    );
    if (width >= 992) {
        const [g, t, q, w] = await Promise.all([
            grid.boundingBox(),
            today.boundingBox(),
            quote.boundingBox(),
            weather.boundingBox()
        ]);
        check(Math.abs(g.width - t.width) <= 2, "Empty Today card must span the grid");
        check(Math.abs(q.y - w.y) <= 2 && q.x < w.x, "Widgets must share the compact row");
    } else {
        const [q, w] = await Promise.all([quote.boundingBox(), weather.boundingBox()]);
        check(w.y >= q.y + q.height, "Mobile widgets must stack");
    }

    fixture.settings.showQuote = false;
    await updateData(fixture);
    await empty.waitFor({ state: "visible" });
    check(await quote.isHidden(), "Disabled quote still visible");
    const [widgetsBox, weatherBox] = await Promise.all([
        page.locator("#dashboard-widgets").boundingBox(),
        weather.boundingBox()
    ]);
    check(
        Math.abs(widgetsBox.width - weatherBox.width) <= 2,
        "Single widget must use all available width"
    );
    fixture.settings.showWeather = false;
    await updateData(fixture);
    await empty.waitFor({ state: "visible" });
    check(
        await page.locator("#dashboard-widgets").isHidden(),
        "Disabled widget area still visible"
    );

    fixture.settings.showQuote = fixture.settings.showWeather = true;
    fixture.tasks[0].dueDate = localDateKey(new Date());
    await updateData(fixture);
    await page.locator("#dashboard-today-list > li").waitFor({ state: "visible" });
    check(
        await grid.evaluate((el) => !el.classList.contains("tf-today-empty")),
        "Populated Today card must clear the empty-state marker"
    );

    // Both previews must remain compact and route to the actual filtered task list.
    fixture.tasks = Array.from({ length: 15 }, (_, i) => ({
        ...fixture.tasks[0],
        id: "view-all-qa-" + i,
        title: "Preview task " + i,
        completed: i >= 7,
        completedAt: i >= 7 ? new Date().toISOString() : null
    }));
    await updateData(fixture);
    await page.locator("#dashboard-today-view-all").waitFor({ state: "visible" });
    check(
        (await page.locator("#dashboard-today-list > li").count()) === 5,
        "Today preview is not capped"
    );
    check(
        (await page.locator("#dashboard-recent-list > li").count()) === 5,
        "Recent preview is not capped"
    );
    const widths = await page.locator(".tf-dashboard-grid").evaluate((el) => {
        const expected = el.getBoundingClientRect().width;
        return [...el.querySelectorAll(":scope > section")].every(
            (section) => Math.abs(section.getBoundingClientRect().width - expected) <= 2
        );
    });
    check(widths, "Dashboard sections do not fill the available row");
    await page.locator("#dashboard-today-view-all").click();
    await page.locator("#task-list > tr").first().waitFor({ state: "attached" });
    check(
        (await page.locator("#task-status").inputValue()) === "today",
        "Today link did not apply filter"
    );
    check(
        (await page.locator("#task-list > tr").count()) === 7,
        "Expected all seven tasks due today"
    );
    await load("index.html");
    await page.locator("#dashboard-recent-view-all").click();
    await page.locator("#task-list > tr").first().waitFor({ state: "attached" });
    check(
        (await page.locator("#task-status").inputValue()) === "completed",
        "Recent link did not apply filter"
    );
    check(
        (await page.locator("#task-list > tr").count()) === 8,
        "Expected all eight completed tasks"
    );

    await load("settings.html");
    // All disclosures must follow their own content height, open OR closed.
    const cards = page.locator(".tf-settings-grid > details");
    for (const card of await cards.all()) {
        const summary = card.locator("summary");
        const body = card.locator(".tf-settings-body");
        check(await card.evaluate((el) => el.open), "Expected settings section to start open");
        check(
            await card.evaluate((el) => {
                const body = el.querySelector(".tf-settings-body").getBoundingClientRect();
                return el.getBoundingClientRect().bottom - body.bottom <= 3;
            }),
            "Open settings card stretches below its content"
        );
        await summary.click();
        check(await body.isHidden(), "Collapsed settings body remains visible");
        const [outer, header] = await Promise.all([card.boundingBox(), summary.boundingBox()]);
        check(
            Math.abs(outer.height - header.height) <= 3,
            "Collapsed settings card is taller than its header"
        );
        await summary.click();
        check(await body.isVisible(), "Settings section did not reopen");
    }
    check(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        "Settings overflows horizontally"
    );
    console.log("PASS", width, theme);
}

let failed = false;
for (const [name, engine] of [
    ["chromium", chromium],
    ["firefox", firefox]
]) {
    let browser;
    try {
        browser = await engine.launch();
    } catch (error) {
        console.error("BLOCKED", name, error.message);
        failed = true;
        continue;
    }
    try {
        for (const width of [375, 768, 1024, 1440, 1920]) {
            for (const theme of ["light", "dark"]) {
                const context = await browser.newContext({ viewport: { width, height: 900 } });
                // No live weather/quote dependency in the layout regression test.
                await context.route(
                    /https:\/\/(?:dummyjson\.com|[^/]+\.open-meteo\.com)\//,
                    (route) => route.abort()
                );
                try {
                    await verify(await context.newPage(), width, theme);
                } catch (error) {
                    console.error("FAIL", name, width, theme, error.message);
                    failed = true;
                } finally {
                    await context.close();
                }
            }
        }
    } finally {
        await browser.close();
    }
}
if (failed) process.exitCode = 1;
