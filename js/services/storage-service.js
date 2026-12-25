import {
    STORAGE_KEY, SCHEMA_VERSION, createDefaultData, isThemeMode
} from "../utils/constants.js";
import { validateAppData } from "../utils/data-validation.js";

export class StorageError extends Error {
    constructor(code, message, cause) {
        super(message, { cause });
        this.name = "StorageError";
        this.code = code;
    }
}

// Sole owner of persistent application-storage I/O.
export class StorageService {
    #storage;

    constructor(storage) {
        this.#storage = storage;
    }

    #getStorage() {
        return this.#storage ?? globalThis.localStorage;
    }

    #validate(data) {
        if (data && typeof data === "object" && !Array.isArray(data) &&
            data.schemaVersion !== SCHEMA_VERSION) {
            throw new StorageError("UNSUPPORTED_SCHEMA", "Unsupported TaskFlow data version.");
        }
        try {
            return validateAppData(data);
        } catch (error) {
            throw new StorageError("INVALID_DATA", "TaskFlow data does not match its schema.", error);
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