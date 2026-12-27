import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { JSDOM } from "jsdom";
import { weatherCondition } from "../js/services/weather-service.js";
import { startQaServer } from "../scripts/qa-server.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const pages = ["index.html", "tasks.html", "upcoming.html", "settings.html"];
const iconPath = "./vendor/bootstrap-icons/bootstrap-icons.css";
const fontPath = "./vendor/bootstrap-icons/bootstrap-icons.woff";
const iconCss = read(iconPath);

test("all pages self-host and preload the same icon font without a CDN dependency", () => {
    for (const page of pages) {
        const dom = new JSDOM(read(page));
        const document = dom.window.document;
        assert.ok(document.querySelector('link[rel="stylesheet"][href="' + iconPath + '"]'));
        const font = document.querySelector('link[rel="preload"][href="' + fontPath + '"]');
        assert.equal(font?.getAttribute("as"), "font");
        assert.equal(font?.getAttribute("crossorigin"), "anonymous");
        assert.doesNotMatch(read(page), /cdn\.jsdelivr\.net\/npm\/bootstrap-icons/);
        dom.window.close();
    }
});

test("initial shell reserves desktop sidebar width before shared layout renders", () => {
    for (const page of pages) {
        const dom = new JSDOM(read(page));
        const sidebar = dom.window.document.getElementById("app-sidebar");
        assert.ok(sidebar);
        assert.equal(sidebar.hidden, false);
        assert.equal(sidebar.children.length, 0);
        dom.window.close();
    }
    const css = read("css/style.css");
    assert.match(css, /#app-sidebar:not\(\[hidden\]\)\s*\{[^}]*width:\s*220px/);
    assert.match(css, /#app-sidebar:not\(\[hidden\]\)\s*\{\s*display:\s*none/);
});

test("local icon subset covers static markup, shared navigation, category actions and weather", () => {
    const sources = [
        ...pages,
        ...readdirSync(new URL("../js/", import.meta.url), {
            recursive: true,
            encoding: "utf8"
        })
            .filter((path) => path.endsWith(".js"))
            .map((path) => "js/" + path)
    ];
    const required = new Set(["house-door", "gear", "pencil", "trash", "lock", "tag"]);
    for (const path of sources) {
        for (const [, name] of read(path).matchAll(/\bbi-([a-z0-9-]+)/g)) required.add(name);
    }
    for (let code = 0; code <= 99; code++) {
        for (const isDay of [true, false]) required.add(weatherCondition(code, isDay).icon);
    }
    const supplied = new Set([...iconCss.matchAll(/\.bi-([a-z0-9-]+)::before/g)].map((m) => m[1]));
    for (const name of required) assert.ok(supplied.has(name), "Missing Bootstrap icon: " + name);
    const bytes = readFileSync(new URL("../" + fontPath, import.meta.url));
    assert.equal(bytes.subarray(0, 4).toString(), "wOFF");
    assert.ok(bytes.byteLength < 10_000, "Icon font should remain a small subset.");
    assert.match(read("vendor/bootstrap-icons/LICENSE"), /MIT License/);
});

test("dedicated QA server delivers the local icon CSS and real font", async () => {
    const server = await startQaServer("");
    try {
        const css = await fetch(new URL(iconPath, server.base));
        assert.equal(css.status, 200);
        assert.match(css.headers.get("content-type"), /text\/css/);
        assert.equal(await css.text(), iconCss);
        const font = await fetch(new URL(fontPath, server.base));
        assert.equal(font.status, 200);
        assert.equal(font.headers.get("content-type"), "font/woff");
        assert.equal(
            Buffer.from(await font.arrayBuffer())
                .subarray(0, 4)
                .toString(),
            "wOFF"
        );
    } finally {
        await server.close();
    }
});
