import { API_CONFIG } from "../utils/constants.js";
import { localDateKey } from "../utils/dates.js";
import { ApiError, ApiService } from "./api-service.js";
import { ApiCache } from "./api-cache.js";

export const FALLBACK_QUOTE = Object.freeze({
    quote: "Small, consistent efforts today lead to big results tomorrow.",
    author: "TaskFlow"
});

export function validateQuote(value) {
    if (
        typeof value?.quote !== "string" ||
        typeof value?.author !== "string" ||
        !value.quote.trim() ||
        !value.author.trim() ||
        value.quote.length > 1000 ||
        value.author.length > 150
    ) {
        throw new ApiError("INVALID_RESPONSE", "The quote service returned invalid data.");
    }
    return { quote: value.quote.trim(), author: value.author.trim() };
}

export function nextLocalMidnight(timestamp) {
    const date = new Date(timestamp);
    date.setHours(24, 0, 0, 0);
    return date.getTime();
}

export class QuoteService {
    constructor({ api = new ApiService(), cache = new ApiCache(), clock = () => Date.now() } = {}) {
        this.api = api;
        this.cache = cache;
        this.clock = clock;
    }

    async load({ force = false } = {}) {
        const day = localDateKey(new Date(this.clock()));
        const result = await this.cache.load({
            key: "quote:" + day,
            validate: validateQuote,
            expires: nextLocalMidnight,
            maxAge: 26 * 60 * 60_000,
            eligible: (savedAt) => localDateKey(new Date(savedAt)) === day,
            fetchValue: () => this.api.get(API_CONFIG.quoteUrl),
            force
        });
        // A response initiated before midnight must not become the next day's quote.
        if (day !== localDateKey(new Date(this.clock()))) return this.load();
        if (result.status === "error")
            return { ...result, status: "fallback", value: FALLBACK_QUOTE };
        return result;
    }
}
