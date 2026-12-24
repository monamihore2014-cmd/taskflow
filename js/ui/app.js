import { StorageService } from "../services/storage-service.js";
import { DEFAULT_THEME } from "../utils/constants.js";
import { createThemeController } from "./theme.js";
import { renderLayout } from "./layout.js";

// Shared initializer for every page entry. Domain state will be added later.
export function initializePage(activePage) {
    const storage = new StorageService();
    const status = document.querySelector("#app-status");
    let preference = DEFAULT_THEME;

    function report(message) {
        status.textContent = message;
        status.hidden = !message;
    }

    try {
        preference = storage.readTheme();
    } catch {
        report("Saved preferences could not be read. Using system theme.");
    }
    const theme = createThemeController({ initialPreference: preference });

    renderLayout({
        activePage,
        preference: theme.preference,
        onThemeChange(next) {
            try {
                storage.saveTheme(next);
                theme.setPreference(next);
                report("");
            } catch {
                report("Could not save the theme. Your previous preference was kept.");
            }
            return theme.preference;
        }
    });

    // Page-specific modules can use this controller when Settings is built.
    return theme;
}
