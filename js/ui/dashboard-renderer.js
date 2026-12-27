import { createCategoryControls } from "./category-settings.js";
import { categoryBadgeClass } from "./task-renderer.js";
import {
    dashboardDateLabel,
    dashboardGreeting,
    getDashboardStats,
    TODAY_TASK_LIMIT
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
    categoryActionsEnabled = Boolean(globalThis.bootstrap?.Modal),
    now = new Date()
}) {
    const byId = (id) => document.getElementById(id);
    const stats = getDashboardStats(tasks, categories, now);
    const focus = document.activeElement;
    const focusedTask = focus?.dataset.dashboardTask;
    const focusedCategory = focus?.dataset.categoryId;
    const focusedCategoryAction = focus?.dataset.categoryAction;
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
    const recentCount = recoveryRequired ? "—" : stats.recentTasks.length;
    byId("recent-heading").textContent = "Recently Completed (" + recentCount + ")";
    const todayPreview = stats.todayTasks.slice(0, TODAY_TASK_LIMIT);
    for (const [name, shown, total, label] of [
        ["today", todayPreview.length, stats.dueToday, "tasks due today"],
        ["recent", stats.recentTasks.length, stats.completed, "completed tasks"]
    ]) {
        const truncated = !recoveryRequired && total > shown;
        byId("dashboard-" + name + "-view-all").hidden = !truncated;
        const count = byId("dashboard-" + name + "-preview-count");
        count.hidden = !truncated;
        count.textContent = truncated ? "Showing " + shown + " of " + total + " " + label : "";
    }
    renderList(
        "today",
        recoveryRequired ? [] : todayPreview.map(todayRow),
        "No incomplete tasks due today."
    );
    renderList(
        "recent",
        recoveryRequired ? [] : stats.recentTasks.map(recentRow),
        "No completed tasks yet."
    );
    renderList(
        "priority",
        recoveryRequired || !stats.total
            ? []
            : stats.priorities.map((item) => breakdownRow(item, stats.total, true)),
        "No tasks to display yet."
    );
    const categoryByName = new Map(categories.map((category) => [category.name, category]));
    renderList(
        "category",
        recoveryRequired
            ? []
            : stats.categories.map((item) => {
                  const row = breakdownRow(item, stats.total, false);
                  const category = categoryByName.get(item.label);
                  if (category) {
                      const controls = node("div", "tf-dashboard-category-controls");
                      if (category.isDefault) {
                          const lock = node("i", "bi bi-lock");
                          lock.setAttribute("aria-hidden", "true");
                          controls.append(lock);
                      }
                      controls.append(
                          createCategoryControls(category, {
                              disabled: !categoryActionsEnabled
                          })
                      );
                      row.append(controls);
                  }
                  return row;
              }),
        "No tasks to display yet."
    );

    if (focusedCategory !== undefined) {
        const replacement = [
            ...byId("dashboard-category-list").querySelectorAll("[data-category-action]")
        ].find(
            (button) =>
                button.dataset.categoryId === focusedCategory &&
                button.dataset.categoryAction === focusedCategoryAction &&
                !button.disabled
        );
        if (replacement) replacement.focus({ preventScroll: true });
        else byId("new-category-name").focus({ preventScroll: true });
    }

    byId("dashboard-quote").hidden = !settings.showQuote;
    byId("dashboard-weather").hidden = !settings.showWeather;
    const hideWidgets = !settings.showQuote && !settings.showWeather;
    byId("dashboard-widgets").hidden = hideWidgets;
    const grid = document.querySelector(".tf-dashboard-grid");
    grid.classList.toggle("tf-no-widgets", hideWidgets);
    grid.classList.toggle("tf-today-empty", recoveryRequired || stats.todayTasks.length === 0);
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
