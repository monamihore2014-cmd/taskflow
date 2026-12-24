import { StorageService } from "../services/storage-service.js";
import { createThemeController } from "../ui/theme.js";
import { DEFAULT_THEME } from "../utils/constants.js";

const storage = new StorageService();
const status = document.querySelector("#theme-preview-status");
const choices = document.querySelectorAll('input[name="theme"]');
let preference = DEFAULT_THEME;
let message = "";

try {
    preference = storage.readTheme();
} catch {
    message = "Saved preferences could not be read. Using system theme; existing data has not been changed.";
}

const theme = createThemeController({ initialPreference: preference });

function syncChoices() {
    choices.forEach((choice) => {
        choice.checked = choice.value === theme.preference;
    });
}

syncChoices();
if (status) status.textContent = message;

choices.forEach((choice) => {
    choice.addEventListener("change", () => {
        if (!choice.checked) return;
        try {
            // Commit the preference first; only then change the UI.
            storage.saveTheme(choice.value);
            theme.setPreference(choice.value);
            if (status) status.textContent = "Theme preference saved.";
        } catch {
            syncChoices();
            if (status) {
                status.textContent = "Could not save the theme. Your previous preference was kept.";
            }
        }
    });
});
