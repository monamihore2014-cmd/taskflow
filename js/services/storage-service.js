import {
    STORAGE_KEY,
    SCHEMA_VERSION,
    DEFAULT_THEME,
    createDefaultData,
    isThemeMode
} from "../utils/constants.js";

// This is the starter storage service. Full task/category validation
// and import validation will be added during the domain milestone.
export class StorageService {
    #storage;

    // Injecting storage lets us test without a browser.
    constructor(storage) {
        this.#storage = storage;
    }

    #getStorage() {
        return this.#storage ?? globalThis.localStorage;
    }

    #readData() {
        const raw = this.#getStorage().getItem(STORAGE_KEY);
        if (raw === null) return createDefaultData();

        const data = JSON.parse(raw);
        if (
            !data ||
            data.schemaVersion !== SCHEMA_VERSION ||
            !Array.isArray(data.tasks) ||
            !Array.isArray(data.categories) ||
            !data.settings ||
            typeof data.settings !== "object" ||
            Array.isArray(data.settings)
        ) {
            throw new Error("Invalid or unsupported TaskFlow data.");
        }
        return data;
    }

    readTheme() {
        const { theme } = this.#readData().settings;
        return isThemeMode(theme) ? theme : DEFAULT_THEME;
    }

    saveTheme(theme) {
        if (!isThemeMode(theme)) throw new Error("Invalid theme.");
        const data = this.#readData();
        const next = {
            ...data,
            settings: { ...data.settings, theme }
        };
        this.#getStorage().setItem(STORAGE_KEY, JSON.stringify(next));
    }
}
