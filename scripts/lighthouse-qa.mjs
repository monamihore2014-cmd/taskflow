// Requires Chrome installed locally; use the same local server as browser QA.
import lighthouse from "lighthouse";
import desktopConfig from "lighthouse/core/config/desktop-config.js";
import { launch } from "chrome-launcher";
import { mkdir, writeFile } from "node:fs/promises";
import { startQaServer } from "./qa-server.mjs";
const out = "qa-results/lighthouse";
const pages = ["index.html", "tasks.html", "upcoming.html", "settings.html"];
const targets = { performance: 85, accessibility: 90, "best-practices": 90, seo: 80 };
const results = [];
await mkdir(out, { recursive: true });
let chrome;
try {
    chrome = await launch({
        chromeFlags: ["--headless", "--disable-gpu"],
        maxConnectionRetries: 10
    });
} catch (error) {
    await writeFile(
        out + "/summary.json",
        JSON.stringify([{ result: "BLOCKED", error: error.message }], null, 2)
    );
    console.error("Lighthouse blocked: " + error.message);
    process.exit(1);
}
const server = await startQaServer().catch(async (error) => {
    await chrome.kill();
    throw error;
});
try {
    for (const page of pages) {
        for (const formFactor of ["mobile", "desktop"]) {
            const name = page.replace(".html", "") + "-" + formFactor;
            try {
                const run = await lighthouse(
                    new URL(page, server.base).href,
                    {
                        port: chrome.port,
                        output: ["html", "json"],
                        logLevel: "error",
                        onlyCategories: Object.keys(targets)
                    },
                    formFactor === "desktop" ? desktopConfig : undefined
                );
                const scores = Object.fromEntries(
                    Object.keys(targets).map((key) => [
                        key,
                        Math.round(run.lhr.categories[key].score * 100)
                    ])
                );
                await writeFile(out + "/" + name + ".html", run.report[0]);
                await writeFile(out + "/" + name + ".json", run.report[1]);
                results.push({
                    page,
                    formFactor,
                    scores,
                    result: Object.keys(targets).every((key) => scores[key] >= targets[key])
                        ? "PASS"
                        : "FAIL"
                });
            } catch (error) {
                results.push({ page, formFactor, result: "FAIL", error: error.message });
            }
        }
    }
} finally {
    try {
        await chrome.kill();
    } finally {
        await server.close();
    }
}
await writeFile(out + "/summary.json", JSON.stringify(results, null, 2));
console.table(
    results.map(({ page, formFactor, scores, result, error }) => ({
        page,
        formFactor,
        ...scores,
        result,
        error
    }))
);
if (results.some((row) => row.result !== "PASS")) process.exitCode = 1;
