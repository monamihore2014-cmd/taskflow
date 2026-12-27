import test from "node:test";
import assert from "node:assert/strict";
import { startQaServer } from "../scripts/qa-server.mjs";

test("QA server serves actual pages and JavaScript without live reload and rejects non-app paths", async () => {
    const server = await startQaServer("");
    try {
        for (const path of ["", "index.html", "tasks.html", "upcoming.html", "settings.html"]) {
            const res = await fetch(new URL(path, server.base));
            assert.equal(res.status, 200);
            assert.match(res.headers.get("content-type"), /text\/html/);
            assert.doesNotMatch(await res.text(), /Live Server|livereload/i);
        }
        const script = await fetch(new URL("js/pages/dashboard.js", server.base));
        assert.equal(script.status, 200);
        assert.match(script.headers.get("content-type"), /text\/javascript/);
        assert.equal((await fetch(new URL("css/style.css", server.base))).status, 200);
        for (const path of [
            "qa-results/browser/results.json",
            ".git/config",
            "package.json",
            "js/%2e%2e%2fREADME.md",
            "missing.html"
        ]) {
            assert.equal((await fetch(new URL(path, server.base))).status, 404);
        }
    } finally {
        await server.close();
    }
});

test("QA URL overrides are normalized and restricted to local servers", async () => {
    const server = await startQaServer("http://localhost:5501/taskflow");
    assert.equal(server.base, "http://localhost:5501/taskflow/");
    await server.close();
    await assert.rejects(startQaServer("https://example.com/"), /local/);
});
