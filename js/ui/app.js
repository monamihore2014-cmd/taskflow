import { AppState } from "../services/app-state.js";
import { createThemeController } from "./theme.js";
import { renderLayout } from "./layout.js";

// Shared initializer for every page; one state owner per page.
export function initializePage(activePage) {
    const state = new AppState();
    const status = document.querySelector("#app-status");

    function report(message) {
        status.textContent = message;
        status.hidden = !message;
    }

    if (state.recoveryRequired) {
        report("Saved data could not be loaded. Using temporary defaults. Changes are disabled until recovery.");
    }

    const theme = createThemeController({
        initialPreference: state.getSettings().theme
    });

    renderLayout({
        activePage,
        preference: theme.preference,
        onThemeChange(next) {
            try {
                state.updateSettings({ theme: next });
                report("");
            } catch {
                report("Could not save the theme. Your previous preference was kept.");
            }
            return theme.preference;
        }
    });

    state.subscribe(({ settings }) => {
        if (theme.preference !== settings.theme) {
            theme.setPreference(settings.theme);
        }
        document.querySelectorAll('#app-header input[name="app-theme"]').forEach((input) => {
            input.checked = input.value === settings.theme;
        });
    });

    return { state, theme };
}