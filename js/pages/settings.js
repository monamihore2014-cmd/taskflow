import { initializePage } from "../ui/app.js";

const { state } = initializePage("settings");

// Read-only preview: the working Appearance menu is in the shared header.
const themeChoices = document.querySelectorAll('input[name="settings-theme"]');

function syncThemePreview({ settings }) {
    themeChoices.forEach((input) => {
        input.checked = input.value === settings.theme;
    });
}

syncThemePreview(state.getSnapshot());
state.subscribe(syncThemePreview);