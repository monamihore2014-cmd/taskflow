import { profileInitials } from "../utils/profile.js";

// Shared layout. All markup here is fixed application content, never user text.
const PAGES = Object.freeze([
    {
        id: "dashboard",
        label: "Dashboard",
        href: "index.html",
        icon: "house-door"
    },
    {
        id: "tasks",
        label: "Tasks",
        href: "tasks.html",
        icon: "check2-square"
    },
    {
        id: "upcoming",
        label: "Upcoming",
        href: "upcoming.html",
        icon: "calendar3"
    },
    {
        id: "settings",
        label: "Settings",
        href: "settings.html",
        icon: "gear"
    }
]);

function links(activePage, withIcons = false) {
    return PAGES.map(({ id, label, href, icon }) => {
        const active = id === activePage;

        return `
            <a class="tf-nav-link${active ? " is-active" : ""}"
               href="./${href}"
               ${active ? 'aria-current="page"' : ""}>
                ${withIcons ? `<i class="bi bi-${icon}" aria-hidden="true"></i>` : ""}
                <span>${label}</span>
            </a>
        `;
    }).join("");
}

function addTaskButton(className = "") {
    return `
        <button
            type="button"
            class="btn btn-primary ${className}"
            data-add-task
            disabled
            title="Add a task"
        >
            <i class="bi bi-plus-lg" aria-hidden="true"></i>
            Add Task
        </button>
    `;
}

function themeMenu(preference) {
    const modes = [
        ["light", "Light"],
        ["dark", "Dark"],
        ["system", "Follow system"]
    ];

    return `
        <div class="tf-theme-menu dropdown">
            <button type="button"
                class="btn tf-theme-trigger"
                data-bs-toggle="dropdown"
                data-bs-auto-close="outside"
                data-bs-display="static"
                aria-expanded="false"
                aria-controls="tf-appearance-options"
                aria-label="Appearance"
                title="Change appearance"
            >
                <i class="bi bi-sun" aria-hidden="true"></i>
                <span class="tf-mobile-theme-label">Appearance</span>
            </button>

            <div class="dropdown-menu dropdown-menu-end tf-theme-options" id="tf-appearance-options">
            <fieldset>
                <legend class="fs-6 fw-semibold mb-2">
                    Appearance
                </legend>

                ${modes
                    .map(
                        ([mode, label]) => `
                    <div class="form-check">
                        <input
                            class="form-check-input"
                            type="radio"
                            name="app-theme"
                            id="app-theme-${mode}"
                            value="${mode}"
                            ${preference === mode ? "checked" : ""}
                        >
                        <label
                            class="form-check-label"
                            for="app-theme-${mode}"
                        >
                            ${label}
                        </label>
                    </div>
                `
                    )
                    .join("")}
            </fieldset>
            </div>
        </div>
    `;
}

function profileButton() {
    return `
        <a
            class="btn tf-theme-trigger"
            href="./settings.html"
            aria-label="TF Profile settings"
            title="Profile settings"
        >
            <span class="tf-header-profile-initials" data-profile-initials aria-hidden="true">TF</span>
            <span class="tf-mobile-theme-label">Profile</span>
        </a>
    `;
}

// Keep the accessible name aligned with the visible initials and mobile label.
export function syncHeaderProfile(settings) {
    document.querySelectorAll("#app-header [data-profile-initials]").forEach((element) => {
        const initials = profileInitials(settings.userName);
        element.textContent = initials;
        element.closest("a").setAttribute("aria-label", initials + " Profile settings");
    });
}

export function renderLayout({ activePage, preference, onThemeChange }) {
    if (!PAGES.some((page) => page.id === activePage)) {
        throw new Error("Unknown page.");
    }

    const header = document.querySelector("#app-header");
    const sidebar = document.querySelector("#app-sidebar");
    const footer = document.querySelector("#app-footer");
    const mobileAction = document.querySelector("#app-mobile-action");

    // Shared header
    header.innerHTML = `
        <header class="tf-header navbar p-0">
            <div class="tf-header-inner w-100">

                <!-- Brand -->
                <a class="tf-brand" href="./index.html">
                    <span
                        class="tf-brand-mark"
                        aria-hidden="true"
                    >✓</span>
                    <span>TaskFlow</span>
                </a>

                <!-- Mobile navigation toggle -->
                <button
                    type="button"
                    class="tf-menu-toggle btn"
                    aria-expanded="false"
                    aria-controls="app-navigation"
                    aria-label="Toggle navigation"
                >
                    <span aria-hidden="true">☰</span>
                </button>

                <div
                    class="tf-nav-panel"
                    id="app-navigation"
                >

                    <!-- Navigation visible only on smaller screens -->
                    <nav
                        class="tf-primary-nav d-lg-none"
                        aria-label="Mobile navigation"
                    >
                        ${links(activePage, true)}
                    </nav>

                    <!-- Right-aligned header actions -->
                    <div class="tf-header-actions ms-lg-auto">

                        ${addTaskButton(activePage === "settings" ? "" : "tf-desktop-action")}

                        ${themeMenu(preference)}

                        ${profileButton()}

                    </div>
                </div>
            </div>
        </header>
    `;

    // Shared desktop sidebar for all four pages
    sidebar.hidden = false;

    sidebar.innerHTML = `
        <aside class="tf-sidebar">
            <nav aria-label="Sidebar navigation">
                ${links(activePage, true)}
            </nav>
        </aside>
    `;

    // Mobile Add Task button
    mobileAction.innerHTML =
        activePage === "settings" ? "" : addTaskButton("tf-mobile-action w-100");

    // Shared footer
    footer.innerHTML = `
        <footer class="tf-footer">
            TaskFlow · ${new Date().getFullYear()} ·
            <a href="https://github.com/monamihore2014-cmd/taskflow">
                GitHub
            </a>
        </footer>
    `;

    // Mobile navigation behavior
    const toggle = header.querySelector(".tf-menu-toggle");
    const panel = header.querySelector(".tf-nav-panel");

    const menu = header.querySelector(".tf-theme-menu");
    const themeTrigger = menu.querySelector("button");
    const themeOptions = menu.querySelector(".dropdown-menu");
    const dropdown = globalThis.bootstrap?.Dropdown?.getOrCreateInstance(themeTrigger);

    function closeAppearance() {
        if (dropdown) dropdown.hide();
        else {
            themeOptions.classList.remove("show");
            themeTrigger.setAttribute("aria-expanded", "false");
        }
    }

    // Preserve appearance control if the Bootstrap CDN is unavailable.
    if (!dropdown) {
        themeTrigger.addEventListener("click", () => {
            const open = themeOptions.classList.toggle("show");
            themeTrigger.setAttribute("aria-expanded", String(open));
        });
        document.addEventListener("click", (event) => {
            if (!menu.contains(event.target)) closeAppearance();
        });
    }

    function closeMobileMenu() {
        closeAppearance();
        panel.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
    }

    toggle.addEventListener("click", () => {
        const open = panel.classList.toggle("is-open");
        if (!open) closeAppearance();

        toggle.setAttribute("aria-expanded", String(open));
    });

    // Reset mobile menu when the viewport changes
    const desktop = window.matchMedia("(min-width: 992px)");

    desktop.addEventListener("change", closeMobileMenu);

    // Appearance selection
    const choices = menu.querySelectorAll('input[name="app-theme"]');

    menu.addEventListener("change", (event) => {
        if (!event.target.matches('input[name="app-theme"]')) {
            return;
        }

        const current = onThemeChange(event.target.value);

        choices.forEach((input) => {
            input.checked = input.value === current;
        });
    });

    // Keyboard accessibility
    header.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") {
            return;
        }

        if (themeOptions.classList.contains("show")) {
            event.stopPropagation();
            event.preventDefault();
            closeAppearance();
            themeTrigger.focus();
        } else if (panel.classList.contains("is-open")) {
            closeMobileMenu();
            toggle.focus();
        }
    });
}
