import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultData, STORAGE_KEY } from "../js/utils/constants.js";
import { StorageService } from "../js/services/storage-service.js";
import { AppState } from "../js/services/app-state.js";
import { WeatherService } from "../js/services/weather-service.js";
import { ApiError, ApiService } from "../js/services/api-service.js";
import { createSettingsController } from "../js/ui/settings-controller.js";
import { profileInitials } from "../js/utils/profile.js";
import { createTaskQuery, queryTasks } from "../js/utils/task-query.js";
import { dashboardGreeting } from "../js/utils/dashboard-stats.js";

const location = { label: "Delhi, India", latitude: 28.6, longitude: 77.2 };
const input = {
    weatherCity: "Kolkata",
    temperatureUnit: "celsius",
    showQuote: true,
    showWeather: true
};
function setup({ initial = null, lookup = async () => location } = {}) {
    let raw = initial;
    let writes = 0;
    let fail = false;
    const calls = [];
    const storage = new StorageService({
        getItem: (key) => {
            assert.equal(key, STORAGE_KEY);
            return raw;
        },
        setItem: (key, value) => {
            assert.equal(key, STORAGE_KEY);
            if (fail) throw Error("quota");
            raw = value;
            writes++;
        }
    });
    const state = new AppState(storage);
    const controller = createSettingsController({
        state,
        weatherService: {
            lookupCity(city) {
                calls.push(city);
                return lookup(city);
            }
        }
    });
    return {
        state,
        controller,
        storage,
        calls,
        get writes() {
            return writes;
        },
        get raw() {
            return raw;
        },
        failWrites() {
            fail = true;
        }
    };
}
const field = (expected) => (error) => error.field === expected;
function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => {
        resolve = yes;
        reject = no;
    });
    return { promise, resolve, reject };
}

test("initials use first and last words, ignore whitespace and handle single names", () => {
    assert.equal(profileInitials("  Monami   Hore "), "MH");
    assert.equal(profileInitials("Monami"), "M");
    assert.equal(profileInitials("Ada Byron Lovelace"), "AL");
});
test("initials handle empty, non-Latin and multi-codepoint graphemes", () => {
    assert.equal(profileInitials("  "), "TF");
    assert.equal(profileInitials(undefined), "TF");
    assert.equal(profileInitials("মোনামি হোর"), "মোহো");
    assert.equal(profileInitials("e\u0301lodie Doe"), "E\u0301D");
});
test("profile saves trimmed display name and survives a new AppState", () => {
    const h = setup();
    assert.equal(h.controller.saveProfile("  Monami Hore  ").userName, "Monami Hore");
    assert.equal(new AppState(h.storage).getSettings().userName, "Monami Hore");
    assert.match(dashboardGreeting(new AppState(h.storage).getSettings().userName), /Monami Hore!/);
});
test("optional empty display name restores the generic greeting", () => {
    const h = setup();
    h.controller.saveProfile("Monami");
    assert.equal(h.controller.saveProfile(" ").userName, "");
    assert.equal(dashboardGreeting("", new Date(2026, 11, 26, 9)), "Good morning!");
});
test("profile rejects invalid and excessively long names without writing", () => {
    const h = setup();
    const writes = h.writes;
    assert.throws(() => h.controller.saveProfile("x".repeat(41)), field("userName"));
    assert.throws(() => h.controller.saveProfile(null), field("userName"));
    assert.equal(h.writes, writes);
});
test("exactly 40 display-name characters are accepted", () => {
    const h = setup();
    assert.equal(h.controller.saveProfile("x".repeat(40)).userName.length, 40);
});
test("no-op trimmed profile saves do not republish or write", () => {
    const h = setup();
    h.controller.saveProfile("Monami");
    const writes = h.writes;
    let events = 0;
    h.state.subscribe(() => events++);
    h.controller.saveProfile(" Monami ");
    assert.equal(h.writes, writes);
    assert.equal(events, 0);
});
test("profile save failure keeps previous committed name", () => {
    const h = setup();
    h.controller.saveProfile("Monami");
    const raw = h.raw;
    h.failWrites();
    assert.throws(() => h.controller.saveProfile("New name"));
    assert.equal(h.raw, raw);
    assert.equal(h.state.getSettings().userName, "Monami");
});
test("all three theme preferences persist and are published through the shared state", () => {
    const h = setup();
    const themes = [];
    h.state.subscribe(({ settings }) => themes.push(settings.theme));
    for (const theme of ["light", "dark", "system"]) {
        assert.equal(h.controller.saveTheme(theme).theme, theme);
        assert.equal(new AppState(h.storage).getSettings().theme, theme);
    }
    assert.deepEqual(themes, ["light", "dark", "system"]);
});
test("invalid or failed theme writes leave the previous appearance unchanged", () => {
    const h = setup();
    assert.throws(() => h.controller.saveTheme("sepia"), field("theme"));
    h.failWrites();
    assert.throws(() => h.controller.saveTheme("dark"));
    assert.equal(h.state.getSettings().theme, "system");
});
test("sorting saves each supported field and direction and initializes Tasks query", () => {
    const h = setup();
    for (const field of ["dueDate", "priority", "createdAt", "title"]) {
        for (const direction of ["asc", "desc"]) {
            h.controller.saveSorting(field, direction);
            const query = createTaskQuery(new AppState(h.storage).getSettings().defaultSort);
            assert.equal(query.sortBy, field);
            assert.equal(query.direction, direction);
        }
    }
});
test("saved sorting is applied to actual Tasks projection", () => {
    const h = setup();
    h.state.createTask({ title: "Alpha task", category: "Study" });
    h.state.createTask({ title: "Zulu task", category: "Study" });
    h.controller.saveSorting("title", "desc");
    const state = new AppState(h.storage);
    assert.deepEqual(
        queryTasks(state.getTasks(), createTaskQuery(state.getSettings().defaultSort)).map(
            (t) => t.title
        ),
        ["Zulu task", "Alpha task"]
    );
});
test("invalid sorting is rejected before persistence", () => {
    const h = setup();
    const raw = h.raw;
    assert.throws(() => h.controller.saveSorting("status", "asc"), field("defaultSort"));
    assert.throws(() => h.controller.saveSorting("title", "sideways"), field("defaultSort"));
    assert.equal(h.raw, raw);
});
test("widget toggles and Fahrenheit save together without checking unchanged city", async () => {
    const h = setup();
    const writes = h.writes;
    await h.controller.saveWidgets({
        ...input,
        temperatureUnit: "fahrenheit",
        showQuote: false,
        showWeather: false
    });
    const saved = new AppState(h.storage).getSettings();
    assert.deepEqual(
        [saved.temperatureUnit, saved.showQuote, saved.showWeather],
        ["fahrenheit", false, false]
    );
    assert.equal(h.calls.length, 0);
    assert.equal(h.writes, writes + 1);
});
test("case and whitespace changes to existing city need no verification request", async () => {
    const h = setup();
    const result = await h.controller.saveWidgets({ ...input, weatherCity: "  kolkata " });
    assert.equal(result.settings.weatherCity, "kolkata");
    assert.equal(result.location, null);
    assert.deepEqual(h.calls, []);
});
test("changed city waits for API validation then saves all four widget fields once", async () => {
    const d = deferred();
    const h = setup({ lookup: () => d.promise });
    const raw = h.raw;
    const pending = h.controller.saveWidgets({
        ...input,
        weatherCity: " Delhi ",
        temperatureUnit: "fahrenheit",
        showQuote: false
    });
    assert.equal(h.raw, raw);
    assert.deepEqual(h.calls, ["Delhi"]);
    d.resolve(location);
    const result = await pending;
    assert.deepEqual(result.location, location);
    assert.equal(result.settings.weatherCity, "Delhi");
    assert.equal(result.settings.showQuote, false);
    assert.equal(result.settings.temperatureUnit, "fahrenheit");
    assert.equal(h.writes, 2);
});
test("changed city is checked even when weather widget is switched off", async () => {
    const h = setup();
    await h.controller.saveWidgets({ ...input, weatherCity: "Delhi", showWeather: false });
    assert.deepEqual(h.calls, ["Delhi"]);
    assert.equal(h.state.getSettings().showWeather, false);
});
test("empty or overlong city rejected before lookup", async () => {
    const h = setup();
    for (const weatherCity of [" ", "x".repeat(101)])
        await assert.rejects(
            h.controller.saveWidgets({ ...input, weatherCity }),
            field("weatherCity")
        );
    assert.deepEqual(h.calls, []);
    assert.equal(h.writes, 1);
});
test("invalid unit and non-boolean toggles rejected before lookup", async () => {
    const h = setup();
    await assert.rejects(
        h.controller.saveWidgets({ ...input, weatherCity: "Delhi", temperatureUnit: "kelvin" }),
        field("temperatureUnit")
    );
    await assert.rejects(
        h.controller.saveWidgets({ ...input, showQuote: "false" }),
        field("widgets")
    );
    await assert.rejects(h.controller.saveWidgets({ ...input, showWeather: 0 }), field("widgets"));
    assert.deepEqual(h.calls, []);
});
test("unknown city preserves entire widget group", async () => {
    const h = setup({
        lookup: async () => {
            throw new ApiError("CITY_NOT_FOUND", "missing");
        }
    });
    const raw = h.raw;
    await assert.rejects(
        h.controller.saveWidgets({ ...input, weatherCity: "Missing", showQuote: false }),
        /No matching city/
    );
    assert.equal(h.raw, raw);
    assert.deepEqual(h.state.getSettings(), createDefaultData().settings);
});
test("offline, timeout, HTTP and malformed responses are recoverable validation failures", async () => {
    for (const code of ["NETWORK", "TIMEOUT", "HTTP", "INVALID_RESPONSE"]) {
        const h = setup({
            lookup: async () => {
                throw new ApiError(code, "failure");
            }
        });
        await assert.rejects(
            h.controller.saveWidgets({ ...input, weatherCity: "Delhi" }),
            /Could not verify the city/
        );
        assert.equal(h.writes, 1);
    }
});
test("same city preferences can save offline", async () => {
    const h = setup({
        lookup: async () => {
            throw Error("offline");
        }
    });
    await h.controller.saveWidgets({ ...input, showWeather: false });
    assert.equal(h.state.getSettings().showWeather, false);
    assert.equal(h.calls.length, 0);
});
test("lookup success followed by storage failure preserves previous settings", async () => {
    const h = setup();
    h.failWrites();
    const raw = h.raw;
    await assert.rejects(
        h.controller.saveWidgets({ ...input, weatherCity: "Delhi", showQuote: false })
    );
    assert.equal(h.raw, raw);
    assert.equal(h.state.getSettings().weatherCity, "Kolkata");
});
test("pending city check prevents duplicate saves and unlocks after failure", async () => {
    const d = deferred();
    let count = 0;
    const h = setup({ lookup: () => (++count === 1 ? d.promise : Promise.resolve(location)) });
    const p = h.controller.saveWidgets({ ...input, weatherCity: "Delhi" });
    await assert.rejects(
        h.controller.saveWidgets({ ...input, weatherCity: "Delhi" }),
        /already in progress/
    );
    assert.equal(h.calls.length, 1);
    d.reject(new ApiError("NETWORK", "offline"));
    await assert.rejects(p);
    await h.controller.saveWidgets({ ...input, weatherCity: "Delhi" });
    assert.equal(h.calls.length, 2);
});
test("pending city check preserves concurrent profile, theme and task commits", async () => {
    const d = deferred();
    const h = setup({ lookup: () => d.promise });
    const p = h.controller.saveWidgets({ ...input, weatherCity: "Delhi" });
    h.controller.saveProfile("Monami");
    h.controller.saveTheme("dark");
    h.state.createTask({ title: "Settings test", category: "Study" });
    d.resolve(location);
    await p;
    const state = new AppState(h.storage);
    assert.equal(state.getSettings().userName, "Monami");
    assert.equal(state.getSettings().theme, "dark");
    assert.equal(state.getSettings().weatherCity, "Delhi");
    assert.equal(state.getTasks().length, 1);
});
test("pending city check cannot overwrite newer widget state", async () => {
    const d = deferred();
    const h = setup({ lookup: () => d.promise });
    const p = h.controller.saveWidgets({ ...input, weatherCity: "Delhi" });
    h.state.updateSettings({ temperatureUnit: "fahrenheit" });
    d.resolve(location);
    await assert.rejects(p, /changed while checking/);
    assert.equal(h.state.getSettings().weatherCity, "Kolkata");
    assert.equal(h.state.getSettings().temperatureUnit, "fahrenheit");
});
test("settings recovery mode blocks all mutations and provider lookups", async () => {
    const h = setup({ initial: "{corrupt" });
    assert.equal(h.state.recoveryRequired, true);
    assert.throws(() => h.controller.saveProfile("Monami"), /needs recovery/);
    assert.throws(() => h.controller.saveTheme("light"), /needs recovery/);
    assert.throws(() => h.controller.saveSorting("title", "desc"), /needs recovery/);
    await assert.rejects(
        h.controller.saveWidgets({ ...input, weatherCity: "Delhi" }),
        /needs recovery/
    );
    assert.deepEqual(h.calls, []);
    assert.equal(h.raw, "{corrupt");
    assert.equal(h.writes, 0);
});
test("weather lookup uses only existing geocoding endpoint and encoded city name", async () => {
    const requests = [];
    const api = new ApiService({
        fetcher: async (url) => {
            requests.push(new URL(url));
            return {
                ok: true,
                json: async () => ({
                    results: [
                        {
                            name: "São Paulo",
                            country: "Brazil",
                            latitude: -23.55,
                            longitude: -46.63
                        }
                    ]
                })
            };
        }
    });
    const result = await new WeatherService({ api }).lookupCity(" São Paulo ");
    assert.equal(result.label, "São Paulo, Brazil");
    assert.equal(requests.length, 1);
    assert.equal(requests[0].hostname, "geocoding-api.open-meteo.com");
    assert.equal(requests[0].searchParams.get("name"), "São Paulo");
});
test("weather lookup rejects no match and invalid coordinates", async () => {
    for (const [payload, code] of [
        [{}, "CITY_NOT_FOUND"],
        [{ results: [{ name: "Delhi", latitude: 180, longitude: 77 }] }, "INVALID_RESPONSE"]
    ]) {
        const service = new WeatherService({ api: { get: async () => payload } });
        await assert.rejects(service.lookupCity("Delhi"), { code });
    }
});
test("direct city lookup rejects blank and oversized strings without network calls", async () => {
    let count = 0;
    const service = new WeatherService({
        api: {
            get: async () => {
                count++;
                return {};
            }
        }
    });
    for (const city of ["", "x".repeat(101), null])
        await assert.rejects(service.lookupCity(city), { code: "INVALID_CITY" });
    assert.equal(count, 0);
});
