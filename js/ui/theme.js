import { DEFAULT_THEME, isThemeMode } from "../utils/constants.js";

// UI-only controller; the page coordinates reading and saving preferences.
export function createThemeController({
    root = document.documentElement,
    mediaQuery = window.matchMedia("(prefers-color-scheme: dark)"),
    initialPreference = DEFAULT_THEME
} = {}) {
    let preference = isThemeMode(initialPreference)
        ? initialPreference
        : DEFAULT_THEME;

    function apply() {
        const resolved = preference === "system"
            ? (mediaQuery.matches ? "dark" : "light")
            : preference;
        root.setAttribute("data-bs-theme", resolved);
    }

    function onSystemChange() {
        if (preference === "system") apply();
    }

    mediaQuery.addEventListener("change", onSystemChange);
    apply();

    return {
        get preference() {
            return preference;
        },
        setPreference(next) {
            if (!isThemeMode(next)) throw new Error("Invalid theme.");
            preference = next;
            apply();
        },
        destroy() {
            mediaQuery.removeEventListener("change", onSystemChange);
        }
    };
}
