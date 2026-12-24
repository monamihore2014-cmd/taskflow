import { initializePage } from "../ui/app.js";

const theme = initializePage("settings");

// Read-only preview: the working Appearance menu is in the shared header.
const themeChoices = document.querySelectorAll('input[name="settings-theme"]');

function syncThemePreview() {
    themeChoices.forEach((input) => {
        input.checked = input.value === theme.preference;
    });
}

syncThemePreview();

document.querySelector("#app-header").addEventListener("change", (event) => {
    if (event.target.matches('input[name="app-theme"]')) {
        syncThemePreview();
    }
});