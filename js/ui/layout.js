// Shared layout. All markup here is fixed application content, never user text.
const PAGES = Object.freeze([
    { id: "dashboard", label: "Dashboard", href: "index.html", icon: "house-door" },
    { id: "tasks", label: "Tasks", href: "tasks.html", icon: "check2-square" },
    { id: "upcoming", label: "Upcoming", href: "upcoming.html", icon: "calendar3" },
    { id: "settings", label: "Settings", href: "settings.html", icon: "gear" }
]);

function links(activePage, withIcons = false) {
    return PAGES.map(({ id, label, href, icon }) => {
        const active = id === activePage;
        return `<a class="tf-nav-link${active ? " is-active" : ""}" href="./${href}"${active ? ' aria-current="page"' : ""}>${withIcons ? `<i class="bi bi-${icon}" aria-hidden="true"></i>` : ""}<span>${label}</span></a>`;
    }).join("");
}

function addTaskButton(className = "") {
    // The form and CRUD are deliberately not implemented during the shell stage.
    return `<button type="button" class="btn btn-primary ${className}" disabled title="Task creation will be enabled in the next task-form stage"><i class="bi bi-plus-lg" aria-hidden="true"></i> Add Task</button>`;
}

function themeMenu(preference, showAvatar) {
    const modes = [["light", "Light"], ["dark", "Dark"], ["system", "Follow system"]];
    return `<details class="tf-theme-menu">
        <summary class="btn tf-theme-trigger" aria-label="Appearance">
            <i class="bi bi-${showAvatar ? "person-circle" : "sun"}" aria-hidden="true"></i>
            <span class="tf-mobile-theme-label">Appearance</span>
        </summary>
        <fieldset class="tf-theme-options">
            <legend class="fs-6 fw-semibold mb-2">Appearance</legend>
            ${modes.map(([mode, label]) => `<div class="form-check"><input class="form-check-input" type="radio" name="app-theme" id="app-theme-${mode}" value="${mode}"${preference === mode ? " checked" : ""}><label class="form-check-label" for="app-theme-${mode}">${label}</label></div>`).join("")}
        </fieldset>
    </details>`;
}

export function renderLayout({ activePage, preference, onThemeChange }) {
    if (!PAGES.some((page) => page.id === activePage)) {
        throw new Error("Unknown page.");
    }
    const hasSidebar = activePage === "upcoming" || activePage === "settings";
    const header = document.querySelector("#app-header");
    const sidebar = document.querySelector("#app-sidebar");
    const footer = document.querySelector("#app-footer");
    const mobileAction = document.querySelector("#app-mobile-action");

    header.innerHTML = `<header class="tf-header">
        <div class="tf-header-inner">
            <a class="tf-brand" href="./index.html"><span class="tf-brand-mark" aria-hidden="true">✓</span><span>TaskFlow</span></a>
            <button type="button" class="tf-menu-toggle btn" aria-expanded="false" aria-controls="app-navigation" aria-label="Toggle navigation"><span aria-hidden="true">☰</span></button>
            <div class="tf-nav-panel" id="app-navigation">
                <nav class="tf-primary-nav" aria-label="Primary navigation">${links(activePage)}</nav>
                <div class="tf-header-actions">
                    ${addTaskButton(activePage === "settings" ? "" : "tf-desktop-action")}
                    ${themeMenu(preference, hasSidebar)}
                </div>
            </div>
        </div>
    </header>`;
    sidebar.hidden = !hasSidebar;
    if (hasSidebar) {
        sidebar.innerHTML = `<aside class="tf-sidebar"><nav aria-label="Sidebar navigation">${links(activePage, true)}</nav></aside>`;
    }
    mobileAction.innerHTML = activePage === "settings" ? "" : addTaskButton("tf-mobile-action w-100");
    footer.innerHTML = `<footer class="tf-footer">TaskFlow · ${new Date().getFullYear()} · <a href="https://github.com/monamihore2014-cmd/taskflow">GitHub</a></footer>`;

    const toggle = header.querySelector(".tf-menu-toggle");
    const panel = header.querySelector(".tf-nav-panel");
    function closeMobileMenu() {
        panel.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
    }
    toggle.addEventListener("click", () => {
        const open = panel.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(open));
    });
    const desktop = window.matchMedia("(min-width: 992px)");
    desktop.addEventListener("change", closeMobileMenu);

    const menu = header.querySelector(".tf-theme-menu");
    const choices = menu.querySelectorAll('input[name="app-theme"]');
    menu.addEventListener("change", (event) => {
        if (!event.target.matches('input[name="app-theme"]')) return;
        const current = onThemeChange(event.target.value);
        choices.forEach((input) => { input.checked = input.value === current; });
    });
    header.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (menu.open) {
            menu.open = false;
            menu.querySelector("summary").focus();
        } else if (panel.classList.contains("is-open")) {
            closeMobileMenu();
            toggle.focus();
        }
    });
}
