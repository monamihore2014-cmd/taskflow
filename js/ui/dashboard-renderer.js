import { categoryBadgeClass } from "./task-renderer.js";
import {
    dashboardDateLabel,
    dashboardGreeting,
    getDashboardStats
} from "../utils/dashboard-stats.js";

const PRIORITY_METERS = { High: "red", Medium: "amber", Low: "green" };
const CATEGORY_METERS = new Map([
    ["Work", "purple"],
    ["Study", "blue"],
    ["Personal", "green"],
    ["Health", "pink"],
    ["Other", "neutral"]
]);

function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function breakdownRow({ label, count }, total, priority) {
    const row = node("li", "tf-breakdown-row");
    const badgeClass = priority ? "tf-priority-" + label.toLowerCase() : categoryBadgeClass(label);
    const meterColor = priority
        ? PRIORITY_METERS[label]
        : (CATEGORY_METERS.get(label) ?? "neutral");
    const meter = node("progress", "tf-meter tf-meter-" + meterColor);
    meter.max = total || 1;
    meter.value = count;
    meter.setAttribute("aria-label", label + ": " + count + " of " + total + " tasks");
    row.append(
        node("span", "badge " + badgeClass, label),
        meter,
        node("span", "tf-breakdown-count", String(count))
    );
    return row;
}

function taskCheckbox(task, id, recent) {
    const input = node(
        "input",
        "form-check-input " + (recent ? "tf-recent-check" : "tf-task-check")
    );
    input.type = "checkbox";
    input.id = id;
    input.checked = task.completed;
    input.dataset.dashboardTask = task.id;
    input.setAttribute("aria-label", (recent ? "Reopen " : "Complete ") + task.title);
    input.title = recent ? "Uncheck to reopen task" : "Check to complete task";
    return input;
}

function todayRow(task, index) {
    const row = node("li", "tf-today-row");
    const id = "dashboard-today-task-" + index;
    const label = node("label", "tf-today-title", task.title);
    label.htmlFor = id;
    const due = node("span", "tf-task-due");
    const icon = node("i", "bi bi-calendar3");
    icon.setAttribute("aria-hidden", "true");
    due.append(icon, document.createTextNode(" Due today"));
    row.append(
        taskCheckbox(task, id, false),
        label,
        node("span", "badge tf-priority-" + task.priority.toLowerCase(), task.priority),
        due
    );
    return row;
}

function recentRow(task, index) {
    const row = node("li", "tf-recent-row");
    const id = "dashboard-recent-task-" + index;
    const label = node("label", "tf-recent-title", task.title);
    label.htmlFor = id;
    const time = node(
        "time",
        "tf-supporting-text",
        dashboardDateLabel(new Date(task.completedAt), true)
    );
    time.dateTime = task.completedAt;
    row.append(taskCheckbox(task, id, true), label, time);
    return row;
}

export function renderDashboard({
    tasks,
    categories,
    settings,
    recoveryRequired,
    now = new Date()
}) {
    const byId = (id) => document.getElementById(id);
    const stats = getDashboardStats(tasks, categories, now);
    const focus = document.activeElement;
    const focusedTask = focus?.dataset.dashboardTask;
    const focusedList = focusedTask !== undefined ? focus.closest("ul")?.id : null;
    byId("dashboard-greeting").textContent = dashboardGreeting(settings.userName, now);
    const date = byId("dashboard-date");
    date.dateTime = stats.todayKey;
    date.textContent = dashboardDateLabel(now);

    for (const element of document.querySelectorAll("[data-dashboard-count]")) {
        element.textContent = recoveryRequired
            ? "—"
            : String(stats[element.dataset.dashboardCount]);
    }

    const meter = byId("dashboard-completion-meter");
    const percent = recoveryRequired ? 0 : stats.completionPercent;
    meter.setAttribute("aria-valuenow", String(percent));
    // The width is a bounded, calculated number, not interpolated user input.
    meter.querySelector(".progress-bar").style.width = percent + "%";
    meter.setAttribute(
        "aria-label",
        recoveryRequired
            ? "Completion unavailable"
            : "Overall completion: " + stats.completionPercent + " percent"
    );
    byId("dashboard-completion-percent").textContent = recoveryRequired
        ? "—"
        : stats.completionPercent + "%";
    byId("dashboard-completion-text").textContent = recoveryRequired
        ? "Task statistics unavailable"
        : stats.completed +
          " of " +
          stats.total +
          (stats.total === 1 ? " task completed" : " tasks completed");

    function renderList(name, rows, normalEmpty) {
        const list = byId("dashboard-" + name + "-list");
        const empty = byId("dashboard-" + name + "-empty");
        list.replaceChildren(...rows);
        list.hidden = rows.length === 0;
        empty.hidden = rows.length !== 0;
        empty.textContent = recoveryRequired ? "Saved task data is unavailable." : normalEmpty;
    }

    byId("today-heading").textContent =
        "Today's Tasks (" + (recoveryRequired ? "—" : stats.dueToday) + ")";
    byId("recent-heading").textContent =
        "Recently Completed (" + (recoveryRequired ? "—" : stats.recentTasks.length) + ")";
    renderList(
        "today",
        recoveryRequired ? [] : stats.todayTasks.map(todayRow),
        "No incomplete tasks due today."
    );
    renderList(
        "recent",
        recoveryRequired ? [] : stats.recentTasks.map(recentRow),
        "No completed tasks yet."
    );
    for (const [name, distribution] of [
        ["priority", stats.priorities],
        ["category", stats.categories]
    ]) {
        renderList(
            name,
            recoveryRequired || !stats.total
                ? []
                : distribution.map((item) => breakdownRow(item, stats.total, name === "priority")),
            "No tasks to display yet."
        );
    }

    byId("dashboard-quote").hidden = !settings.showQuote;
    byId("dashboard-weather").hidden = !settings.showWeather;
    const hideWidgets = !settings.showQuote && !settings.showWeather;
    byId("dashboard-widgets").hidden = hideWidgets;
    document.querySelector(".tf-dashboard-grid").classList.toggle("tf-no-widgets", hideWidgets);
    byId("dashboard-weather-city").textContent = settings.weatherCity;

    // A completion or reopening may move its checkbox into the other list.
    // Restore focus by task identity, never by the changing row index.
    if (focusedTask !== undefined) {
        const replacement = [...document.querySelectorAll("[data-dashboard-task]")].find(
            (element) => element.dataset.dashboardTask === focusedTask
        );
        if (replacement)
            replacement.focus({ preventScroll: replacement.closest("ul")?.id === focusedList });
        else
            byId(
                focusedList === "dashboard-today-list" ? "today-heading" : "recent-heading"
            ).focus();
    }
}