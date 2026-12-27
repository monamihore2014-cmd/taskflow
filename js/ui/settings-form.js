import { profileInitials } from "../utils/profile.js";
import { ValidationError } from "../utils/validation.js";

// Bind the existing controls; publish only after AppState persists successfully.
// Each section keeps unsaved input independent of unrelated state commits.
export function bindSettingsForm({ state, controller, feedback, root = document }) {
    const byId = (id) => root.getElementById(id);
    const name = byId("display-name");
    const city = byId("weather-city");
    const unit = byId("temperature-unit");
    const quote = byId("show-quote");
    const weather = byId("show-weather");
    const sort = byId("default-sort");
    const direction = byId("default-direction");
    const choices = [...root.querySelectorAll('input[name="settings-theme"]')];
    const widgetStatus = byId("weather-city-status");
    const saveWidgets = byId("save-widget-preferences");
    const fields = ["profile-fields", "theme-fields", "sorting-fields", "widget-fields"].map(byId);
    let previous = null;
    let busy = false;

    function clearError(input, errorId) {
        input.classList.remove("is-invalid");
        input.removeAttribute("aria-invalid");
        const error = byId(errorId);
        error.textContent = "";
        error.hidden = true;
    }

    function showError(input, errorId, message) {
        input.classList.add("is-invalid");
        input.setAttribute("aria-invalid", "true");
        const error = byId(errorId);
        error.textContent = message;
        error.hidden = false;
        input.focus();
    }

    function syncTheme(settings) {
        for (const input of choices) input.checked = input.value === settings.theme;
    }

    function syncWidgets(settings) {
        city.value = settings.weatherCity;
        unit.value = settings.temperatureUnit;
        quote.checked = settings.showQuote;
        weather.checked = settings.showWeather;
        clearError(city, "weather-city-error");
    }

    function sync({ settings }, event) {
        const replaced = event?.type === "data-replaced" && event.restorePreferences;
        if (replaced || !previous || previous.userName !== settings.userName) {
            name.value = settings.userName;
            byId("profile-initials").textContent = profileInitials(settings.userName);
            clearError(name, "display-name-error");
        }
        syncTheme(settings);
        if (
            replaced ||
            !previous ||
            previous.defaultSort.field !== settings.defaultSort.field ||
            previous.defaultSort.direction !== settings.defaultSort.direction
        ) {
            sort.value = settings.defaultSort.field;
            direction.value = settings.defaultSort.direction;
        }
        if (
            replaced ||
            !previous ||
            ["weatherCity", "temperatureUnit", "showQuote", "showWeather"].some(
                (key) => previous[key] !== settings[key]
            )
        ) {
            syncWidgets(settings);
        }
        if (replaced) widgetStatus.textContent = "";
        previous = settings;
        fields.forEach((field) => {
            field.disabled = state.recoveryRequired || (field.id === "widget-fields" && busy);
        });
    }

    function saveMessage(error, fallback) {
        return error instanceof ValidationError ? error.message : fallback;
    }

    name.addEventListener("input", () => clearError(name, "display-name-error"));
    city.addEventListener("input", () => {
        clearError(city, "weather-city-error");
        widgetStatus.textContent = "";
    });

    byId("profile-form").addEventListener("submit", (event) => {
        event.preventDefault();
        if (state.recoveryRequired) return;
        try {
            const saved = controller.saveProfile(name.value);
            // A trimmed no-op might not publish a state change.
            name.value = saved.userName;
            clearError(name, "display-name-error");
            feedback.success("Profile saved.");
        } catch (error) {
            const message = saveMessage(
                error,
                "Could not save profile. Your previous profile was kept."
            );
            if (error instanceof ValidationError && error.field === "userName")
                showError(name, "display-name-error", message);
            feedback.error(message);
        }
    });

    byId("theme-fields").addEventListener("change", (event) => {
        if (!choices.includes(event.target) || !event.target.checked || state.recoveryRequired)
            return;
        try {
            controller.saveTheme(event.target.value);
            feedback.success("Appearance saved.");
        } catch (error) {
            syncTheme(state.getSettings());
            feedback.error(
                saveMessage(error, "Could not save appearance. Your previous theme was kept.")
            );
        }
    });

    byId("sorting-form").addEventListener("submit", (event) => {
        event.preventDefault();
        if (state.recoveryRequired) return;
        try {
            const saved = controller.saveSorting(sort.value, direction.value);
            sort.value = saved.defaultSort.field;
            direction.value = saved.defaultSort.direction;
            feedback.success("Default task sorting saved.");
        } catch (error) {
            feedback.error(
                saveMessage(error, "Could not save sorting. Your previous preferences were kept.")
            );
        }
    });

    byId("widgets-form").addEventListener("submit", async (event) => {
        event.preventDefault();
        if (busy || state.recoveryRequired) return;
        const input = {
            weatherCity: city.value,
            temperatureUnit: unit.value,
            showQuote: quote.checked,
            showWeather: weather.checked
        };
        clearError(city, "weather-city-error");
        widgetStatus.textContent = "Saving preferences…";
        busy = true;
        const widgetFields = byId("widget-fields");
        widgetFields.disabled = true;
        widgetFields.setAttribute("aria-busy", "true");
        saveWidgets.textContent = "Saving…";
        let invalidMessage = null;
        try {
            const { settings, location } = await controller.saveWidgets(input);
            syncWidgets(settings);
            widgetStatus.textContent = location
                ? "Verified location: " + location.label
                : "Preferences saved.";
            feedback.success("Widget preferences saved.");
        } catch (error) {
            invalidMessage =
                error instanceof ValidationError && error.field === "weatherCity"
                    ? error.message
                    : null;
            widgetStatus.textContent = "";
            feedback.error(
                saveMessage(
                    error,
                    "Could not save widget preferences. Your previous preferences were kept."
                )
            );
        } finally {
            busy = false;
            widgetFields.disabled = state.recoveryRequired;
            widgetFields.removeAttribute("aria-busy");
            saveWidgets.textContent = "Save preferences";
            if (invalidMessage) showError(city, "weather-city-error", invalidMessage);
            else if (!state.recoveryRequired && root.activeElement === root.body)
                saveWidgets.focus();
        }
    });

    sync(state.getSnapshot());
    return state.subscribe(sync);
}
