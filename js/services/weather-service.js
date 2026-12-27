import { API_CONFIG } from "../utils/constants.js";
import { ApiError, ApiService } from "./api-service.js";
import { ApiCache } from "./api-cache.js";

const invalid = () =>
    new ApiError("INVALID_RESPONSE", "The weather service returned invalid data.");
const finite = (value) => typeof value === "number" && Number.isFinite(value);
const validText = (value, max) => typeof value === "string" && value.trim() && value.length <= max;
const validDate = (value) =>
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;

export function weatherCondition(code, isDay) {
    const clearIcon = isDay ? "sun" : "moon-stars";
    if (code === 0) return { label: "Clear sky", icon: clearIcon };
    if (code === 1) return { label: "Mainly clear", icon: isDay ? "cloud-sun" : "cloud-moon" };
    if (code === 2) return { label: "Partly cloudy", icon: isDay ? "cloud-sun" : "cloud-moon" };
    if (code === 3) return { label: "Overcast", icon: "clouds" };
    if ([45, 48].includes(code)) return { label: "Fog", icon: "cloud-fog2" };
    if ([51, 53, 55].includes(code)) return { label: "Drizzle", icon: "cloud-drizzle" };
    if ([56, 57].includes(code)) return { label: "Freezing drizzle", icon: "cloud-sleet" };
    if ([61, 63, 65, 80, 81, 82].includes(code)) return { label: "Rain", icon: "cloud-rain" };
    if ([66, 67].includes(code)) return { label: "Freezing rain", icon: "cloud-sleet" };
    if ([71, 73, 75, 77, 85, 86].includes(code)) return { label: "Snow", icon: "cloud-snow" };
    if ([95, 96, 99].includes(code)) return { label: "Thunderstorm", icon: "cloud-lightning-rain" };
    return { label: "Unknown conditions", icon: "cloud" };
}

export function validateLocation(payload) {
    if (!payload || typeof payload !== "object" || payload.error) throw invalid();
    if (
        payload.results === undefined ||
        (Array.isArray(payload.results) && !payload.results.length)
    ) {
        throw new ApiError(
            "CITY_NOT_FOUND",
            "City not found. Check the saved weather city in Settings."
        );
    }
    if (!Array.isArray(payload.results)) throw invalid();
    const item = payload.results[0];
    if (
        !validText(item?.name, 150) ||
        !finite(item.latitude) ||
        Math.abs(item.latitude) > 90 ||
        !finite(item.longitude) ||
        Math.abs(item.longitude) > 180
    )
        throw invalid();
    return {
        label: [item.name, item.admin1, item.country]
            .filter((value) => validText(value, 150))
            .filter((value, index, all) => all.indexOf(value) === index)
            .join(", "),
        latitude: item.latitude,
        longitude: item.longitude
    };
}

export function validateWeather(value) {
    if (
        !validText(value?.city, 450) ||
        !["celsius", "fahrenheit"].includes(value.unit) ||
        !finite(value.temperature) ||
        !finite(value.minimum) ||
        !finite(value.maximum) ||
        value.minimum > value.maximum ||
        !Number.isInteger(value.code) ||
        value.code < 0 ||
        value.code > 99 ||
        ![0, 1].includes(value.isDay) ||
        !validDate(value.date) ||
        typeof value.time !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.time) ||
        value.time.slice(0, 10) !== value.date ||
        !validText(value.timezone, 100)
    )
        throw invalid();
    return {
        city: value.city,
        unit: value.unit,
        temperature: value.temperature,
        minimum: value.minimum,
        maximum: value.maximum,
        code: value.code,
        isDay: value.isDay,
        date: value.date,
        time: value.time,
        timezone: value.timezone
    };
}

export function normalizeForecast(payload, location, unit) {
    const current = payload?.current;
    const daily = payload?.daily;
    const expectedUnit = unit === "fahrenheit" ? "°F" : "°C";
    if (
        payload?.error ||
        typeof current?.time !== "string" ||
        !Array.isArray(daily?.time) ||
        !Array.isArray(daily.temperature_2m_min) ||
        !Array.isArray(daily.temperature_2m_max) ||
        payload.current_units?.temperature_2m !== expectedUnit ||
        payload.daily_units?.temperature_2m_min !== expectedUnit ||
        payload.daily_units?.temperature_2m_max !== expectedUnit
    )
        throw invalid();
    const date = current.time.slice(0, 10);
    const index = daily.time.indexOf(date);
    if (index === -1) throw invalid();
    return validateWeather({
        city: location.label,
        unit,
        temperature: current.temperature_2m,
        minimum: daily.temperature_2m_min[index],
        maximum: daily.temperature_2m_max[index],
        code: current.weather_code,
        isDay: current.is_day,
        date,
        time: current.time,
        timezone: payload.timezone
    });
}

export class WeatherService {
    constructor({ api = new ApiService(), cache = new ApiCache() } = {}) {
        this.api = api;
        this.cache = cache;
    }

    // Settings can validate a city without requesting or caching a forecast.
    async lookupCity(city) {
        const name = typeof city === "string" ? city.trim() : "";
        if (!name || name.length > 100) {
            throw new ApiError("INVALID_CITY", "Enter a weather city of 1–100 characters.");
        }
        const geo = new URL(API_CONFIG.geocodingUrl);
        geo.search = new URLSearchParams({ name, count: "1", language: "en", format: "json" });
        return validateLocation(await this.api.get(geo.href));
    }

    load({ city, unit = "celsius", force = false }) {
        const name = typeof city === "string" ? city.trim() : "";
        if (!name || name.length > 100 || !["celsius", "fahrenheit"].includes(unit)) {
            return Promise.resolve({
                status: "error",
                error: new ApiError("INVALID_CITY", "Check weather preferences in Settings."),
                nextAt: Date.now() + API_CONFIG.retryMs
            });
        }
        return this.cache.load({
            key: "weather:" + name.toLowerCase() + ":" + unit,
            validate: (value) => {
                const normalized = validateWeather(value);
                if (normalized.unit !== unit) throw invalid();
                return normalized;
            },
            expires: (savedAt) => savedAt + API_CONFIG.weatherTtlMs,
            maxAge: API_CONFIG.weatherStaleMs,
            force,
            fetchValue: async () => {
                const location = await this.lookupCity(name);
                const forecast = new URL(API_CONFIG.weatherUrl);
                forecast.search = new URLSearchParams({
                    latitude: String(location.latitude),
                    longitude: String(location.longitude),
                    current: "temperature_2m,weather_code,is_day",
                    daily: "temperature_2m_min,temperature_2m_max",
                    timezone: "auto",
                    forecast_days: "1",
                    temperature_unit: unit
                });
                return normalizeForecast(await this.api.get(forecast.href), location, unit);
            }
        });
    }
}
