import test from "node:test";
import assert from "node:assert/strict";
import {
    API_CACHE_KEY,
    API_CONFIG,
    STORAGE_KEY,
    createDefaultData
} from "../js/utils/constants.js";
import { StorageService } from "../js/services/storage-service.js";
import { ApiService } from "../js/services/api-service.js";
import { ApiCache } from "../js/services/api-cache.js";
import {
    QuoteService,
    validateQuote,
    FALLBACK_QUOTE,
    nextLocalMidnight
} from "../js/services/quote-service.js";
import {
    WeatherService,
    normalizeForecast,
    validateLocation,
    validateWeather,
    weatherCondition
} from "../js/services/weather-service.js";
import { createWidgetController } from "../js/ui/dashboard-widgets.js";

function memoryStorage() {
    const map = new Map();
    return {
        getItem: (key) => map.get(key) ?? null,
        setItem: (key, value) => map.set(key, String(value)),
        removeItem: (key) => map.delete(key)
    };
}
const response = (data) => ({ ok: true, json: async () => data });
const quote = { quote: "Keep going.", author: "Example" };
const city = {
    name: "Kolkata",
    admin1: "West Bengal",
    country: "India",
    latitude: 22.57,
    longitude: 88.36
};
const forecast = (unit = "°C") => ({
    timezone: "Asia/Kolkata",
    current: { time: "2026-12-26T12:00", temperature_2m: 24, weather_code: 2, is_day: 1 },
    daily: { time: ["2026-12-26"], temperature_2m_min: [16], temperature_2m_max: [27] },
    current_units: { temperature_2m: unit },
    daily_units: { temperature_2m_min: unit, temperature_2m_max: unit }
});
function setup(time = new Date(2026, 11, 26, 12).getTime(), storage = memoryStorage()) {
    let now = time;
    const clock = () => now;
    const persistence = new StorageService(storage);
    return {
        storage,
        persistence,
        clock,
        advance: (ms) => {
            now += ms;
        },
        cache: new ApiCache({ storage: persistence, clock })
    };
}
function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => {
        resolve = yes;
        reject = no;
    });
    return { promise, resolve, reject };
}

test("ApiService sends GET JSON with no credentials and an abort signal", async () => {
    const api = new ApiService({
        fetcher: async (url, options) => {
            assert.equal(url, "https://example.test/");
            assert.equal(options.credentials, "omit");
            assert.equal(options.cache, "no-store");
            assert.equal(options.headers.Accept, "application/json");
            assert.ok(options.signal instanceof AbortSignal);
            return response(quote);
        }
    });
    assert.deepEqual(await api.get("https://example.test/"), quote);
});
test("ApiService distinguishes network, HTTP and invalid JSON failures", async () => {
    for (const [fetcher, code] of [
        [
            async () => {
                throw Error("offline");
            },
            "NETWORK"
        ],
        [async () => ({ ok: false, status: 429 }), "HTTP"],
        [
            async () => ({
                ok: true,
                json: async () => {
                    throw Error("bad JSON");
                }
            }),
            "INVALID_RESPONSE"
        ]
    ])
        await assert.rejects(new ApiService({ fetcher }).get("https://example.test/"), { code });
});
test("timeout aborts a hung request even when fetch ignores the signal", async () => {
    let signal;
    const api = new ApiService({
        timeoutMs: 5,
        fetcher: (_, options) => {
            signal = options.signal;
            return new Promise(() => {});
        }
    });
    await assert.rejects(api.get("https://example.test/"), { code: "TIMEOUT" });
    assert.equal(signal.aborted, true);
});
test("timeout also covers hanging JSON decoding", async () => {
    const api = new ApiService({
        timeoutMs: 5,
        fetcher: async () => ({ ok: true, json: () => new Promise(() => {}) })
    });
    await assert.rejects(api.get("https://example.test/"), { code: "TIMEOUT" });
});
test("quote validation trims text and rejects absent, empty or non-string attribution", () => {
    assert.deepEqual(validateQuote({ quote: "  Keep going. ", author: " Example " }), quote);
    for (const invalid of [
        null,
        {},
        { quote: "", author: "Example" },
        { quote: "Text", author: 3 },
        { quote: "x".repeat(1001), author: "X" }
    ]) {
        assert.throws(() => validateQuote(invalid), { code: "INVALID_RESPONSE" });
    }
});
test("quote caches until next local midnight and persists across instances", async () => {
    const h = setup();
    let calls = 0;
    const api = {
        get: async (url) => {
            assert.equal(url, API_CONFIG.quoteUrl);
            calls++;
            return quote;
        }
    };
    const svc = new QuoteService({ api, cache: h.cache, clock: h.clock });
    assert.equal((await svc.load()).nextAt, nextLocalMidnight(h.clock()));
    assert.equal((await svc.load()).cached, true);
    const reloaded = new QuoteService({
        api,
        cache: new ApiCache({ storage: h.persistence, clock: h.clock }),
        clock: h.clock
    });
    assert.equal((await reloaded.load()).cached, true);
    assert.equal(calls, 1);
    h.advance(nextLocalMidnight(h.clock()) - h.clock());
    await reloaded.load();
    assert.equal(calls, 2);
});
test("manual new quote bypasses cache, while concurrent calls share a pending fetch", async () => {
    const h = setup();
    let calls = 0;
    const svc = new QuoteService({
        api: { get: async () => ({ ...quote, quote: "Quote " + ++calls }) },
        cache: h.cache,
        clock: h.clock
    });
    const first = await svc.load();
    const [a, b] = await Promise.all([svc.load({ force: true }), svc.load({ force: true })]);
    assert.equal(calls, 2);
    assert.notEqual(a.value.quote, first.value.quote);
    assert.deepEqual(a, b);
    assert.deepEqual((await svc.load()).value, a.value);
});
test("unavailable quote shows labeled built-in fallback without caching it", async () => {
    const h = setup();
    let online = false;
    const svc = new QuoteService({
        api: {
            get: async () => {
                if (!online) throw Error("offline");
                return quote;
            }
        },
        cache: h.cache,
        clock: h.clock
    });
    assert.deepEqual((await svc.load()).value, FALLBACK_QUOTE);
    assert.equal(h.storage.getItem(API_CACHE_KEY), null);
    online = true;
    assert.equal((await svc.load()).status, "ready");
});
test("failed quote refresh retains the cached quote only on that day", async () => {
    const h = setup();
    let online = true;
    const svc = new QuoteService({
        api: {
            get: async () => {
                if (!online) throw Error("offline");
                return quote;
            }
        },
        cache: h.cache,
        clock: h.clock
    });
    await svc.load();
    online = false;
    assert.equal((await svc.load({ force: true })).status, "stale");
    h.advance(nextLocalMidnight(h.clock()) - h.clock());
    assert.equal((await svc.load()).status, "fallback");
});
test("quote request crossing midnight loads the new day's quote", async () => {
    const h = setup(new Date(2026, 11, 26, 23, 59).getTime());
    const d = deferred();
    let calls = 0;
    const svc = new QuoteService({
        api: {
            get: () => (++calls === 1 ? d.promise : Promise.resolve({ ...quote, quote: "New day" }))
        },
        cache: h.cache,
        clock: h.clock
    });
    const pending = svc.load();
    h.advance(60_000);
    d.resolve(quote);
    assert.equal((await pending).value.quote, "New day");
    assert.equal(calls, 2);
});
test("geocoding validates coordinates and distinguishes missing city", () => {
    assert.equal(validateLocation({ results: [city] }).label, "Kolkata, West Bengal, India");
    assert.throws(() => validateLocation({}), { code: "CITY_NOT_FOUND" });
    assert.throws(() => validateLocation({ results: [] }), { code: "CITY_NOT_FOUND" });
    assert.throws(() => validateLocation({ results: [{ ...city, latitude: 91 }] }), {
        code: "INVALID_RESPONSE"
    });
    assert.throws(() => validateLocation({ results: "invalid" }), { code: "INVALID_RESPONSE" });
});
test("forecast matches local observation day to daily low and high", () => {
    const payload = forecast();
    payload.daily = {
        time: ["2026-12-25", "2026-12-26"],
        temperature_2m_min: [10, 16],
        temperature_2m_max: [20, 27]
    };
    const result = normalizeForecast(payload, validateLocation({ results: [city] }), "celsius");
    assert.deepEqual(
        [result.temperature, result.minimum, result.maximum, result.date],
        [24, 16, 27, "2026-12-26"]
    );
});
test("forecast rejects invalid values, unit mismatches and missing day", () => {
    const loc = validateLocation({ results: [city] });
    for (const p of [
        null,
        { ...forecast(), current: { ...forecast().current, temperature_2m: null } },
        { ...forecast(), daily: { ...forecast().daily, temperature_2m_min: [99] } },
        { ...forecast(), daily: { ...forecast().daily, time: ["2026-12-25"] } },
        forecast("°F"),
        { ...forecast(), current: { ...forecast().current, weather_code: "2" } }
    ])
        assert.throws(() => normalizeForecast(p, loc, "celsius"), { code: "INVALID_RESPONSE" });
});
test("WMO icons handle day/night, rain, snow, thunderstorms and unknown codes", () => {
    assert.equal(weatherCondition(0, true).icon, "sun");
    assert.equal(weatherCondition(0, false).icon, "moon-stars");
    assert.equal(weatherCondition(2, false).icon, "cloud-moon");
    assert.equal(weatherCondition(80, true).icon, "cloud-rain");
    assert.equal(weatherCondition(85, false).icon, "cloud-snow");
    assert.equal(weatherCondition(99, true).icon, "cloud-lightning-rain");
    assert.equal(weatherCondition(4, true).label, "Unknown conditions");
});
test("weather queries encode saved city, coordinate lookup, timezone and temperature unit", async () => {
    const h = setup();
    const calls = [];
    const svc = new WeatherService({
        cache: h.cache,
        api: {
            get: async (url) => {
                const parsed = new URL(url);
                calls.push(parsed);
                return parsed.hostname.startsWith("geocoding")
                    ? { results: [city] }
                    : forecast("°F");
            }
        }
    });
    const result = await svc.load({ city: "Kolkata & vicinity", unit: "fahrenheit" });
    assert.equal(calls[0].searchParams.get("name"), "Kolkata & vicinity");
    assert.equal(calls[1].searchParams.get("latitude"), "22.57");
    assert.equal(calls[1].searchParams.get("timezone"), "auto");
    assert.equal(calls[1].searchParams.get("temperature_unit"), "fahrenheit");
    assert.equal(result.value.unit, "fahrenheit");
});
test("weather deduplicates same city/unit requests and normalizes whitespace/case", async () => {
    const h = setup();
    let calls = 0;
    const svc = new WeatherService({
        cache: h.cache,
        api: {
            get: async (url) => {
                calls++;
                return url.includes("geocoding") ? { results: [city] } : forecast();
            }
        }
    });
    const [a, b] = await Promise.all([
        svc.load({ city: "Kolkata" }),
        svc.load({ city: " kolkata " })
    ]);
    assert.equal(calls, 2);
    assert.deepEqual(a, b);
    assert.equal((await svc.load({ city: "KOLKATA" })).cached, true);
    assert.equal(calls, 2);
});
test("weather refreshes after 15 minutes and respects distinct city/unit cache keys", async () => {
    const h = setup();
    let calls = 0;
    const svc = new WeatherService({
        cache: h.cache,
        api: {
            get: async (url) => {
                calls++;
                if (url.includes("geocoding")) return { results: [city] };
                return forecast(
                    new URL(url).searchParams.get("temperature_unit") === "fahrenheit" ? "°F" : "°C"
                );
            }
        }
    });
    await svc.load({ city: "Kolkata" });
    await svc.load({ city: "Kolkata", unit: "fahrenheit" });
    await svc.load({ city: "Delhi" });
    assert.equal(calls, 6);
    h.advance(API_CONFIG.weatherTtlMs);
    await svc.load({ city: "Kolkata" });
    assert.equal(calls, 8);
});
test("weather stale fallback is limited to 24 hours and correct city/units", async () => {
    const h = setup();
    let online = true;
    const svc = new WeatherService({
        cache: h.cache,
        api: {
            get: async (url) => {
                if (!online) throw Error("offline");
                return url.includes("geocoding") ? { results: [city] } : forecast();
            }
        }
    });
    await svc.load({ city: "Kolkata" });
    online = false;
    h.advance(API_CONFIG.weatherTtlMs);
    const stale = await svc.load({ city: "Kolkata" });
    assert.equal(stale.status, "stale");
    assert.equal(stale.value.temperature, 24);
    assert.equal((await svc.load({ city: "Delhi" })).status, "error");
    assert.equal((await svc.load({ city: "Kolkata", unit: "fahrenheit" })).status, "error");
    h.advance(API_CONFIG.weatherStaleMs);
    assert.equal((await svc.load({ city: "Kolkata" })).status, "error");
});
test("weather city not found does not call forecast", async () => {
    const h = setup();
    let calls = 0;
    const svc = new WeatherService({
        cache: h.cache,
        api: {
            get: async () => {
                calls++;
                return {};
            }
        }
    });
    const result = await svc.load({ city: "Unknown" });
    assert.equal(result.status, "error");
    assert.equal(result.error.code, "CITY_NOT_FOUND");
    assert.equal(calls, 1);
});
test("corrupt cache and invalid cached weather are misses; app data is untouched", async () => {
    const h = setup();
    h.persistence.initialize();
    const before = h.storage.getItem(STORAGE_KEY);
    h.storage.setItem(API_CACHE_KEY, "{bad");
    assert.equal(h.persistence.readApiCache("x"), null);
    h.storage.setItem(
        API_CACHE_KEY,
        JSON.stringify([
            {
                key: "weather:kolkata:celsius",
                savedAt: h.clock(),
                expiresAt: h.clock() + API_CONFIG.weatherTtlMs,
                value: { temperature: "bad" }
            }
        ])
    );
    const svc = new WeatherService({
        cache: h.cache,
        api: { get: async (url) => (url.includes("geocoding") ? { results: [city] } : forecast()) }
    });
    assert.equal((await svc.load({ city: "Kolkata" })).cached, false);
    assert.equal(h.storage.getItem(STORAGE_KEY), before);
    h.persistence.clearApiCache();
    assert.equal(h.storage.getItem(STORAGE_KEY), before);
});
test("cache ignores entries with future timestamp or invalid expiry", async () => {
    const h = setup();
    const key = "quote:" + new Date(h.clock()).getFullYear() + "-12-26";
    for (const [savedAt, expiresAt] of [
        [h.clock() + 1, nextLocalMidnight(h.clock())],
        [h.clock(), h.clock() + 9_999_999]
    ]) {
        h.storage.setItem(
            API_CACHE_KEY,
            JSON.stringify([{ key, savedAt, expiresAt, value: quote }])
        );
        const svc = new QuoteService({
            clock: h.clock,
            cache: new ApiCache({ storage: h.persistence, clock: h.clock }),
            api: { get: async () => ({ ...quote, quote: "Fresh" }) }
        });
        assert.equal((await svc.load()).value.quote, "Fresh");
    }
});
test("blocked cache storage falls back to memory and requests still work", async () => {
    const storage = {
        getItem() {
            throw Error("blocked");
        },
        setItem() {
            throw Error("quota");
        }
    };
    const h = setup(undefined, storage);
    let calls = 0;
    const svc = new QuoteService({
        clock: h.clock,
        cache: h.cache,
        api: {
            get: async () => {
                calls++;
                return quote;
            }
        }
    });
    assert.equal((await svc.load()).status, "ready");
    assert.equal((await svc.load()).cached, true);
    assert.equal(calls, 1);
});
test("persistent cache is bounded and only replaces matching keys", () => {
    const h = setup();
    for (let i = 0; i < 25; i++)
        h.persistence.saveApiCache({ key: String(i), savedAt: 1, expiresAt: 2, value: quote });
    const entries = JSON.parse(h.storage.getItem(API_CACHE_KEY));
    assert.equal(entries.length, API_CONFIG.maxCacheEntries);
    assert.equal(entries[0].key, "24");
    h.persistence.saveApiCache({
        key: "24",
        savedAt: 2,
        expiresAt: 3,
        value: { ...quote, quote: "Changed" }
    });
    assert.equal(h.persistence.readApiCache("24").value.quote, "Changed");
    assert.equal(JSON.parse(h.storage.getItem(API_CACHE_KEY)).length, API_CONFIG.maxCacheEntries);
});
test("normalized cached weather rejects corrupt date and mismatched date/time", () => {
    const value = normalizeForecast(forecast(), validateLocation({ results: [city] }), "celsius");
    assert.throws(() =>
        validateWeather({ ...value, date: "2026-02-30", time: "2026-02-30T12:00" })
    );
    assert.throws(() => validateWeather({ ...value, time: "2026-12-25T12:00" }));
});
function controllerHarness() {
    const h = setup();
    const calls = [];
    const draws = [];
    const d = [];
    const service = (kind) => ({
        load(options) {
            calls.push([kind, options]);
            const pending = deferred();
            d.push(pending);
            return pending.promise;
        }
    });
    const c = createWidgetController({
        quoteService: service("quote"),
        weatherService: service("weather"),
        clock: h.clock,
        render: (kind, result, settings) => draws.push({ kind, result, settings })
    });
    return {
        ...h,
        calls,
        draws,
        d,
        c,
        defaults: createDefaultData().settings,
        outcome: () => ({ status: "ready", value: quote, nextAt: h.clock() + 900_000 })
    };
}
test("disabled widgets and recovery mode do not request providers", async () => {
    const h = controllerHarness();
    await h.c.sync({ ...h.defaults, showQuote: false, showWeather: false });
    assert.equal(h.calls.length, 0);
    await h.c.sync(h.defaults, true);
    assert.equal(h.calls.length, 0);
    assert.deepEqual(
        h.draws.map((d) => d.result.status),
        ["unavailable", "unavailable"]
    );
});
test("widgets load independently and task/theme updates do not duplicate requests", async () => {
    const h = controllerHarness();
    const loading = h.c.sync(h.defaults);
    await Promise.resolve();
    await h.c.sync({ ...h.defaults, theme: "dark" });
    assert.equal(h.calls.length, 2);
    h.d[0].resolve(h.outcome());
    h.d[1].resolve(h.outcome());
    await loading;
    await h.c.sync(h.defaults);
    assert.equal(h.calls.length, 2);
});
test("late old-city response cannot overwrite a newer city or unit", async () => {
    const h = controllerHarness();
    const settings = { ...h.defaults, showQuote: false };
    const old = h.c.sync(settings);
    await Promise.resolve();
    const next = h.c.sync({ ...settings, weatherCity: "Delhi", temperatureUnit: "fahrenheit" });
    await Promise.resolve();
    h.d[1].resolve(h.outcome());
    await next;
    h.d[0].resolve(h.outcome());
    await old;
    assert.equal(h.draws.filter((d) => d.result.status === "ready").length, 1);
    assert.equal(h.draws.at(-1).settings.weatherCity, "Delhi");
});
test("hidden pending widget ignores result and can reload on re-enable", async () => {
    const h = controllerHarness();
    const settings = { ...h.defaults, showWeather: false };
    const first = h.c.sync(settings);
    await Promise.resolve();
    await h.c.sync({ ...settings, showQuote: false });
    h.d[0].resolve(h.outcome());
    await first;
    assert.equal(h.draws.filter((d) => d.result.status === "ready").length, 0);
    const again = h.c.sync(settings);
    await Promise.resolve();
    h.d[1].resolve(h.outcome());
    await again;
    assert.equal(h.draws.filter((d) => d.result.status === "ready").length, 1);
});
test("manual refresh only refreshes target widget and ignores rapid clicks", async () => {
    const h = controllerHarness();
    const start = h.c.sync(h.defaults);
    await Promise.resolve();
    h.d[0].resolve(h.outcome());
    h.d[1].resolve(h.outcome());
    await start;
    const refresh = h.c.refresh("quote");
    await Promise.resolve();
    await h.c.refresh("quote");
    assert.deepEqual(h.calls[2], ["quote", { force: true }]);
    assert.equal(h.calls.length, 3);
    h.d[2].resolve(h.outcome());
    await refresh;
});
test("controller retries after cooldown but not on every AppState render", async () => {
    const h = controllerHarness();
    const settings = { ...h.defaults, showWeather: false };
    const first = h.c.sync(settings);
    await Promise.resolve();
    h.d[0].reject(Error("offline"));
    await first;
    await h.c.sync(settings);
    assert.equal(h.calls.length, 1);
    h.advance(API_CONFIG.retryMs);
    const retry = h.c.sync(settings);
    await Promise.resolve();
    assert.deepEqual(h.calls[1], ["quote", { force: true }]);
    h.d[1].resolve(h.outcome());
    await retry;
    assert.equal(h.calls.length, 2);
});
