import { API_CONFIG } from "../utils/constants.js";
import { localDateKey } from "../utils/dates.js";
import { FALLBACK_QUOTE } from "../services/quote-service.js";
import { weatherCondition } from "../services/weather-service.js";

// One independent request lifecycle per widget. Generation checks stop a slow
// old city/unit request from overwriting the latest preferences.
export function createWidgetController({
    quoteService,
    weatherService,
    render,
    clock = () => Date.now()
}) {
    const slots = {
        quote: { key: null, version: 0, pending: false, nextAt: 0, retry: false },
        weather: { key: null, version: 0, pending: false, nextAt: 0, retry: false }
    };
    let context = null;

    function sync(settings, recoveryRequired = false, forceKind = null) {
        context = { settings, recoveryRequired };
        const now = clock();
        const requests = [];
        for (const kind of ["quote", "weather"]) {
            const slot = slots[kind];
            const enabled = kind === "quote" ? settings.showQuote : settings.showWeather;
            const key = !enabled
                ? null
                : recoveryRequired
                  ? "recovery"
                  : kind === "quote"
                    ? localDateKey(new Date(now))
                    : JSON.stringify([settings.weatherCity, settings.temperatureUnit]);
            const changed = key !== slot.key;
            if (changed) {
                slot.key = key;
                slot.version++;
                slot.pending = false;
                slot.nextAt = 0;
                slot.retry = false;
            }
            if (!enabled) continue;
            if (recoveryRequired) {
                if (changed) render(kind, { status: "unavailable" }, settings);
                continue;
            }
            const requestedForce = forceKind === kind;
            // A refresh of one widget must not trigger a request for the other.
            if (
                (forceKind && !requestedForce) ||
                slot.pending ||
                (!changed && !requestedForce && now < slot.nextAt)
            )
                continue;
            const force = requestedForce || slot.retry;
            const version = ++slot.version;
            slot.pending = true;
            render(kind, { status: "loading", preserve: !changed }, settings);
            const request = Promise.resolve()
                .then(() =>
                    kind === "quote"
                        ? quoteService.load({ force })
                        : weatherService.load({
                              city: settings.weatherCity,
                              unit: settings.temperatureUnit,
                              force
                          })
                )
                .catch((error) => ({
                    status: "error",
                    error,
                    nextAt: clock() + API_CONFIG.retryMs
                }))
                .then((result) => {
                    if (version !== slot.version) return;
                    slot.pending = false;
                    slot.nextAt = result.nextAt;
                    slot.retry = result.status !== "ready";
                    render(kind, result, settings);
                });
            requests.push(request);
        }
        return Promise.all(requests);
    }

    return {
        sync,
        refresh(kind) {
            if (context && (kind === "quote" || kind === "weather")) {
                return sync(context.settings, context.recoveryRequired, kind);
            }
            return Promise.resolve([]);
        }
    };
}

export function renderWidget(kind, result, settings) {
    const byId = (id) => document.getElementById("dashboard-" + id);
    const loading = result.status === "loading";
    const hasValue = Boolean(result.value);
    const preserve = loading && result.preserve;
    const status = byId(kind + "-status");
    const section = byId(kind);
    const button = byId(kind === "quote" ? "new-quote" : "refresh-weather");
    section.setAttribute("aria-busy", String(loading));
    byId(kind + "-spinner").hidden = !loading;
    button.disabled = loading || result.status === "unavailable";
    const errorMessage =
        result.error?.code === "CITY_NOT_FOUND" || result.error?.code === "INVALID_CITY"
            ? result.error.message
            : "Service unavailable. Please try again.";

    if (kind === "quote") {
        const body = byId("quote-body");
        if (!preserve) {
            body.hidden = !hasValue && !loading;
            byId("quote-source").hidden = !hasValue || result.status === "fallback";
        }
        if (hasValue || (loading && !preserve)) {
            const quote = result.value ?? FALLBACK_QUOTE;
            byId("quote-text").textContent = quote.quote;
            byId("quote-author").textContent = "— " + quote.author;
        }
        button.querySelector("span").textContent =
            result.status === "fallback" || result.status === "error" ? "Retry quote" : "New quote";
        status.textContent = loading
            ? preserve
                ? "Loading quote…"
                : "Loading daily quote… Showing a built-in quote for now."
            : result.status === "unavailable"
              ? "Saved widget preferences are unavailable."
              : result.status === "fallback"
                ? "Quote service unavailable. Showing a built-in quote."
                : result.status === "stale"
                  ? "Refresh failed. Showing the saved quote."
                  : result.status === "error"
                    ? errorMessage
                    : "Daily quote";
        return;
    }

    if (!preserve) {
        byId("weather-city").textContent = hasValue ? result.value.city : settings.weatherCity;
        for (const field of ["icon", "temperature", "condition", "range"])
            byId("weather-" + field).hidden = !hasValue;
    }
    if (hasValue) {
        const value = result.value;
        const condition = weatherCondition(value.code, value.isDay === 1);
        const unit = value.unit === "fahrenheit" ? "°F" : "°C";
        const format = (temperature) => Math.round(temperature) + unit;
        byId("weather-icon").className = "bi bi-" + condition.icon + " tf-weather-icon";
        byId("weather-temperature").textContent = format(value.temperature);
        byId("weather-condition").textContent = condition.label;
        byId("weather-high").textContent = "High: " + format(value.maximum);
        byId("weather-low").textContent = "Low: " + format(value.minimum);
    }
    const observation = hasValue
        ? result.value.time.replace("T", " ") + " (" + result.value.timezone + ")"
        : "";
    status.textContent = loading
        ? "Loading weather…"
        : result.status === "unavailable"
          ? "Saved widget preferences are unavailable."
          : result.status === "stale"
            ? "Update failed. Showing saved weather from " + observation + "."
            : result.status === "error"
              ? errorMessage
              : "Conditions as of " + observation + (result.cached ? " · Cached" : "");
}
