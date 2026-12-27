import { API_CONFIG } from "../utils/constants.js";
import { StorageService } from "./storage-service.js";

// Shared cache policy. Values are normalized before use, even after storage read.
// The in-flight map deduplicates concurrent calls including manual refreshes.
export class ApiCache {
    #memory = new Map();
    #pending = new Map();

    constructor({ storage = new StorageService(), clock = () => Date.now() } = {}) {
        this.storage = storage;
        this.clock = clock;
    }

    #remember(key, entry) {
        this.#memory.delete(key);
        this.#memory.set(key, entry);
        if (this.#memory.size > API_CONFIG.maxCacheEntries) {
            this.#memory.delete(this.#memory.keys().next().value);
        }
    }

    load({ key, validate, expires, maxAge, fetchValue, force = false, eligible = () => true }) {
        if (this.#pending.has(key)) return this.#pending.get(key);
        const now = this.clock();
        let cached = null;
        for (const entry of [this.#memory.get(key), this.storage.readApiCache(key)]) {
            if (
                !entry ||
                !Number.isFinite(entry.savedAt) ||
                entry.savedAt > now ||
                now - entry.savedAt > maxAge ||
                !eligible(entry.savedAt) ||
                entry.expiresAt !== expires(entry.savedAt)
            )
                continue;
            try {
                const candidate = { ...entry, value: validate(entry.value) };
                if (!cached || candidate.savedAt > cached.savedAt) cached = candidate;
            } catch {
                /* invalid cached provider data is a cache miss */
            }
        }
        if (cached && !force && now < cached.expiresAt) {
            this.#remember(key, cached);
            return Promise.resolve({
                status: "ready",
                value: cached.value,
                savedAt: cached.savedAt,
                nextAt: cached.expiresAt,
                cached: true
            });
        }
        const operation = Promise.resolve()
            .then(async () => {
                try {
                    const value = validate(await fetchValue());
                    const savedAt = this.clock();
                    const entry = { key, value, savedAt, expiresAt: expires(savedAt) };
                    this.#remember(key, entry);
                    this.storage.saveApiCache(entry);
                    return {
                        status: "ready",
                        value,
                        savedAt,
                        nextAt: entry.expiresAt,
                        cached: false
                    };
                } catch (error) {
                    const failedAt = this.clock();
                    if (
                        cached &&
                        failedAt - cached.savedAt <= maxAge &&
                        failedAt >= cached.savedAt
                    ) {
                        return {
                            status: "stale",
                            value: cached.value,
                            savedAt: cached.savedAt,
                            nextAt: failedAt + API_CONFIG.retryMs,
                            error
                        };
                    }
                    return { status: "error", nextAt: failedAt + API_CONFIG.retryMs, error };
                }
            })
            .finally(() => this.#pending.delete(key));
        this.#pending.set(key, operation);
        return operation;
    }
}
