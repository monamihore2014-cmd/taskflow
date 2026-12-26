import { AppState } from "../services/app-state.js";
import { createThemeController } from "./theme.js";
import { renderLayout } from "./layout.js";
import { createFeedback } from "./feedback.js";
import { createTaskDialogs } from "./task-form.js";
import { profileInitials } from "../utils/profile.js";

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

    function syncProfile(settings) {
        document.querySelectorAll("[data-profile-initials]").forEach((element) => {
            element.textContent = profileInitials(settings.userName);
        });
    }
    syncProfile(state.getSettings());
    if (state.recoveryRequired) {
        document.querySelectorAll('#app-header input[name="app-theme"]').forEach((input) => { input.disabled = true; });
    }

    state.subscribe(({ settings }, event) => {
        syncProfile(settings);
        if (theme.preference !== settings.theme) {
            theme.setPreference(settings.theme);
        }
        document.querySelectorAll('#app-header input[name="app-theme"]').forEach((input) => {
            input.checked = input.value === settings.theme;
            input.disabled = state.recoveryRequired;
        });
        if (!state.recoveryRequired && event?.type === "data-replaced") {
            report("");
            if (globalThis.bootstrap?.Modal) {
                document.querySelectorAll("[data-add-task]").forEach((button) => {
                    button.disabled = false;
                    button.title = "Add a task";
                });
            }
        }
    });

    const feedback = createFeedback();
    let taskDialogs = null;
    if (globalThis.bootstrap?.Modal) {
        taskDialogs = createTaskDialogs({ state, feedback });
        document.querySelectorAll("[data-add-task]").forEach((button) => {
            button.disabled = state.recoveryRequired;
            button.title = state.recoveryRequired ? "Saved data needs recovery" : "Add a task";
            button.addEventListener("click", () => taskDialogs.openAdd(button));
        });
    } else {
        feedback.error("Task dialogs could not load. Please refresh the page.");
    }

    return { state, theme, feedback, taskDialogs };
}