import { validateSettings } from "../utils/data-validation.js";
import { ValidationError } from "../utils/validation.js";

const WIDGET_FIELDS = ["weatherCity", "temperatureUnit", "showQuote", "showWeather"];
const sameWidgetPreferences = (a, b) => WIDGET_FIELDS.every((field) => a[field] === b[field]);

// Independent form actions; AppState remains the sole writer of preferences.
// No DOM or browser storage access here, so validation/transactions are testable.
export function createSettingsController({ state, weatherService }) {
    let pending = false;

    function assertWritable() {
        if (state.recoveryRequired)
            throw new Error("Saved data needs recovery. Preferences cannot be changed.");
    }

    return {
        saveProfile(userName) {
            assertWritable();
            return state.updateSettings({ userName });
        },

        saveTheme(theme) {
            assertWritable();
            return state.updateSettings({ theme });
        },

        saveSorting(field, direction) {
            assertWritable();
            return state.updateSettings({ defaultSort: { field, direction } });
        },

        async saveWidgets(input) {
            assertWritable();
            if (pending) throw new Error("Weather city validation is already in progress.");
            const previous = state.getSettings();
            const generation = state.dataGeneration;
            const candidate = validateSettings({
                ...previous,
                weatherCity: input.weatherCity,
                temperatureUnit: input.temperatureUnit,
                showQuote: input.showQuote,
                showWeather: input.showWeather
            });
            if (candidate.weatherCity.length > 100) {
                throw new ValidationError(
                    "weatherCity",
                    "Enter a weather city of 1–100 characters."
                );
            }
            let location = null;
            pending = true;
            try {
                if (candidate.weatherCity.toLowerCase() !== previous.weatherCity.toLowerCase()) {
                    try {
                        location = await weatherService.lookupCity(candidate.weatherCity);
                    } catch (error) {
                        const message =
                            error?.code === "CITY_NOT_FOUND"
                                ? "No matching city found. Check the spelling or try another city."
                                : "Could not verify the city. Check your connection and try again.";
                        throw new ValidationError("weatherCity", message);
                    }
                }

                // If another commit changed this group while the lookup was pending,
                // do not overwrite it. Unrelated theme/profile/task commits are safe.
                if (
                    generation !== state.dataGeneration ||
                    !sameWidgetPreferences(previous, state.getSettings())
                ) {
                    throw new Error(
                        "Widget preferences changed while checking the city. Review them and try again."
                    );
                }
                const patch = Object.fromEntries(
                    WIDGET_FIELDS.map((field) => [field, candidate[field]])
                );
                return { settings: state.updateSettings(patch), location };
            } finally {
                pending = false;
            }
        }
    };
}
