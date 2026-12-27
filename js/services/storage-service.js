import {
    STORAGE_KEY,
    SCHEMA_VERSION,
    createDefaultData,
    isThemeMode,
    TASKS_VIEW_KEY,
    UPCOMING_VIEW_KEY,
    UPCOMING_GROUP_KEYS,
    DEFAULT_UPCOMING_OPEN,
    API_CACHE_KEY,
    API_CONFIG
} from "../utils/constants.js";
import { normalizeTaskQuery } from "../utils/task-query.js";
import { validateAppData } from "../utils/data-validation.js";

export class StorageError extends Error {
    constructor(code, message, cause) {
        super(message, { cause });
        this.name = "StorageError";
        this.code = code;
    }
}

// Sole owner of persistent application-storage and session-view I/O.
export class StorageService {
    #storage;
    #sessionStorage;

    constructor(storage, sessionStorage) {
        this.#storage = storage;
        this.#sessionStorage = sessionStorage;
    }

    #getSessionStorage() {
        return this.#sessionStorage ?? globalThis.sessionStorage;
    }

    readTasksView(defaultSort) {
        try {
            return normalizeTaskQuery(
                JSON.parse(this.#getSessionStorage().getItem(TASKS_VIEW_KEY)),
                defaultSort
            );
        } catch {
            return normalizeTaskQuery(null, defaultSort);
        }
    }

    saveTasksView(query, defaultSort) {
        const normalized = normalizeTaskQuery(query, defaultSort);
        try {
            this.#getSessionStorage().setItem(TASKS_VIEW_KEY, JSON.stringify(normalized));
            return true;
        } catch {
            // Session view persistence is optional if storage is unavailable.
            return false;
        }
    }

    #normalizeUpcomingView(openGroups) {
        if (
            !Array.isArray(openGroups) ||
            [...openGroups].some((key) => !UPCOMING_GROUP_KEYS.includes(key))
        ) {
            throw new StorageError("INVALID_VIEW", "Invalid Upcoming accordion state.");
        }
        return UPCOMING_GROUP_KEYS.filter((key) => openGroups.includes(key));
    }

    // View-only recovery must never block task operations or overwrite task data.
    readUpcomingView() {
        try {
            const raw = this.#getSessionStorage().getItem(UPCOMING_VIEW_KEY);
            if (raw === null) return [...DEFAULT_UPCOMING_OPEN];
            return this.#normalizeUpcomingView(JSON.parse(raw)?.openGroups);
        } catch {
            return [...DEFAULT_UPCOMING_OPEN];
        }
    }

    saveUpcomingView(openGroups) {
        const normalized = this.#normalizeUpcomingView(openGroups);
        try {
            this.#getSessionStorage().setItem(
                UPCOMING_VIEW_KEY,
                JSON.stringify({ openGroups: normalized })
            );
        } catch (error) {
            throw new StorageError(
                "SESSION_WRITE_FAILED",
                "Could not save Upcoming accordion state.",
                error
            );
        }
        return normalized;
    }

    #getStorage() {
        return this.#storage ?? globalThis.localStorage;
    }

    // Discard malformed cache entries; cache errors never enter data recovery.
    #readApiEntries() {
        try {
            const entries = JSON.parse(this.#getStorage().getItem(API_CACHE_KEY));
            if (!Array.isArray(entries)) return [];
            return entries.filter(
                (entry) =>
                    entry &&
                    typeof entry.key === "string" &&
                    Number.isFinite(entry.savedAt) &&
                    Number.isFinite(entry.expiresAt) &&
                    entry.expiresAt > entry.savedAt &&
                    entry.value &&
                    typeof entry.value === "object"
            );
        } catch {
            return [];
        }
    }

    readApiCache(key) {
        return this.#readApiEntries().find((entry) => entry.key === key) ?? null;
    }

    saveApiCache(entry) {
        try {
            const entries = [
                entry,
                ...this.#readApiEntries().filter((item) => item.key !== entry.key)
            ].slice(0, API_CONFIG.maxCacheEntries);
            this.#getStorage().setItem(API_CACHE_KEY, JSON.stringify(entries));
            return true;
        } catch {
            // API values remain usable through the service's in-memory cache.
            return false;
        }
    }

    clearApiCache() {
        try {
            this.#getStorage().removeItem(API_CACHE_KEY);
            return true;
        } catch {
            return false;
        }
    }

    #validate(data) {
        if (
            data &&
            typeof data === "object" &&
            !Array.isArray(data) &&
            data.schemaVersion !== SCHEMA_VERSION
        ) {
            throw new StorageError("UNSUPPORTED_SCHEMA", "Unsupported TaskFlow data version.");
        }
        try {
            return validateAppData(data);
        } catch (error) {
            throw new StorageError(
                "INVALID_DATA",
                "TaskFlow data does not match its schema.",
                error
            );
        }
    }

    // null means no saved record. A stored JSON null is invalid data.
    #readExisting() {
        let raw;
        try {
            raw = this.#getStorage().getItem(STORAGE_KEY);
        } catch (error) {
            throw new StorageError("READ_FAILED", "Could not read TaskFlow data.", error);
        }
        if (raw === null) return null;

        let parsed;
        try {
            parsed = JSON.parse(raw);
        } catch (error) {
            throw new StorageError("CORRUPT_JSON", "Saved TaskFlow data is unreadable.", error);
        }
        return this.#validate(parsed);
    }

    #write(snapshot) {
        try {
            this.#getStorage().setItem(STORAGE_KEY, JSON.stringify(snapshot));
        } catch (error) {
            throw new StorageError("WRITE_FAILED", "Could not save TaskFlow data.", error);
        }
    }

    readData() {
        return this.#readExisting() ?? createDefaultData();
    }

    initialize() {
        const existing = this.#readExisting();
        if (existing !== null) return existing;

        const defaults = createDefaultData();
        this.#write(defaults);
        return defaults;
    }

    // For the future AppState: show defaults on failure, but block normal writes
    // against unreadable or incompatible saved data.
    loadData() {
        try {
            return { data: this.initialize(), recoveryRequired: false, error: null };
        } catch (error) {
            if (!(error instanceof StorageError)) throw error;
            return { data: createDefaultData(), recoveryRequired: true, error };
        }
    }

    saveData(data) {
        const snapshot = this.#validate(data);
        // Never overwrite an unreadable, invalid or newer saved document.
        this.#readExisting();
        this.#write(snapshot);
        return snapshot;
    }

    // Explicitly confirmed data-management operations compare the saved baseline.
    // Recovery may replace unreadable/unsupported data, but never a valid record
    // that appeared after opening the recovery screen, nor a failed storage read.
    saveDataChange(data, expected, { recovery = false } = {}) {
        const snapshot = this.#validate(data);
        let current = null;
        try {
            current = this.#readExisting();
        } catch (error) {
            if (
                !recovery ||
                !["CORRUPT_JSON", "INVALID_DATA", "UNSUPPORTED_SCHEMA"].includes(error.code)
            ) {
                throw error;
            }
        }
        if (
            recovery
                ? current !== null
                : current === null || JSON.stringify(current) !== JSON.stringify(expected)
        ) {
            throw new StorageError(
                "STALE_DATA",
                "Saved data changed. Refresh the page before trying again."
            );
        }
        this.#write(snapshot);
        return snapshot;
    }

    // These are auxiliary records, not part of the atomic primary snapshot.
    // Never call clear(); unrelated same-origin storage must be preserved.
    clearDataManagementExtras() {
        const failed = [];
        for (const [key, getStorage] of [
            [API_CACHE_KEY, () => this.#getStorage()],
            [UPCOMING_VIEW_KEY, () => this.#getSessionStorage()],
            [TASKS_VIEW_KEY, () => this.#getSessionStorage()]
        ]) {
            try {
                getStorage().removeItem(key);
            } catch {
                failed.push(key);
            }
        }
        return failed;
    }

    // Keep the existing shared app/theme interface.
    readTheme() {
        return this.initialize().settings.theme;
    }

    saveTheme(theme) {
        if (!isThemeMode(theme)) {
            throw new StorageError("INVALID_DATA", "Invalid theme preference.");
        }
        const current = this.readData();
        const next = {
            ...current,
            settings: { ...current.settings, theme }
        };
        this.saveData(next);
    }
}
