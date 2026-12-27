import { UPCOMING_GROUP_KEYS } from "../utils/constants.js";
import { categoryBadgeClass, taskDueDate } from "./task-renderer.js";
import { dashboardDateLabel } from "../utils/dashboard-stats.js";
import { groupUpcomingTasks } from "../utils/upcoming-groups.js";

const EMPTY_MESSAGES = {
    overdue: "No overdue tasks.",
    today: "No incomplete tasks due today.",
    tomorrow: "No tasks due tomorrow.",
    "this-week": "No other tasks due this week.",
    later: "No tasks due later.",
    "no-due-date": "No tasks without a due date."
};

// Fixed markup only; all task text, IDs and badge labels are assigned safely.
function createRow() {
    const row = document.createElement("li");
    row.className = "tf-upcoming-task";
    row.innerHTML = `
        <input type="checkbox" class="form-check-input m-0" data-upcoming-complete>
        <div class="tf-upcoming-task-info">
            <span class="fw-semibold" data-task-title></span>
            <div class="tf-upcoming-badges">
                <span class="badge" data-task-category></span>
                <span class="badge" data-task-priority></span>
            </div>
            <span data-task-due>
                <i class="bi bi-calendar3" aria-hidden="true"></i>
                <time></time><span data-due-label></span>
            </span>
        </div>
        <div class="tf-upcoming-actions">
            <button type="button" class="btn btn-outline-primary btn-sm" data-upcoming-action="edit">
                <i class="bi bi-pencil" aria-hidden="true"></i>
            </button>
            <button type="button" class="btn btn-outline-danger btn-sm" data-upcoming-action="delete">
                <i class="bi bi-trash" aria-hidden="true"></i>
            </button>
        </div>`;
    return row;
}

function updateRow(row, task, todayKey, dialogsAvailable) {
    row.dataset.taskId = task.id;
    row.querySelector("[data-task-title]").textContent = task.title;
    const checkbox = row.querySelector("[data-upcoming-complete]");
    checkbox.checked = false;
    checkbox.setAttribute("aria-label", "Complete " + task.title);

    const category = row.querySelector("[data-task-category]");
    category.className = "badge " + categoryBadgeClass(task.category);
    category.textContent = task.category;
    const priority = row.querySelector("[data-task-priority]");
    priority.className = "badge tf-priority-" + task.priority.toLowerCase();
    priority.textContent = task.priority;

    const due = taskDueDate(task.dueDate, false, todayKey);
    const dueArea = row.querySelector("[data-task-due]");
    dueArea.className = due.overdue ? "tf-task-overdue" : "tf-supporting-text";
    const time = dueArea.querySelector("time");
    time.hidden = task.dueDate === null;
    if (task.dueDate === null) {
        time.removeAttribute("datetime");
        time.textContent = "";
    } else {
        time.dateTime = task.dueDate;
        time.textContent = due.absolute;
    }
    dueArea.querySelector("[data-due-label]").textContent =
        task.dueDate === null ? " No due date" : " · " + due.relative;

    for (const button of row.querySelectorAll("[data-upcoming-action]")) {
        const label = (button.dataset.upcomingAction === "edit" ? "Edit " : "Delete ") + task.title;
        button.setAttribute("aria-label", label);
        button.title = label;
        button.disabled = !dialogsAvailable;
    }
}

// Preserve details nodes and row identity across renders. The same row can
// move between groups after edits; accordion state stays untouched.
export function renderUpcoming({
    tasks,
    recoveryRequired = false,
    dialogsAvailable = true,
    now = new Date()
}) {
    const container = document.querySelector(".tf-upcoming-groups");
    const { todayKey, groups } = groupUpcomingTasks(recoveryRequired ? [] : tasks, now);
    const date = document.getElementById("upcoming-date");
    date.dateTime = todayKey;
    date.textContent = dashboardDateLabel(now);

    const focused = document.activeElement;
    const focusedGroup = focused?.closest(".tf-upcoming-task")?.closest("details");
    const rows = new Map(
        [...container.querySelectorAll("[data-task-id]")].map((row) => [row.dataset.taskId, row])
    );
    const visibleIds = new Set(
        Object.values(groups)
            .flat()
            .map((task) => task.id)
    );
    for (const [id, row] of rows) {
        if (!visibleIds.has(id)) row.remove();
    }

    for (const key of UPCOMING_GROUP_KEYS) {
        const details = container.querySelector('[data-group="' + key + '"]');
        const list = details.querySelector("ul");
        const groupTasks = groups[key];
        details.querySelector("[data-group-count]").textContent = recoveryRequired
            ? "—"
            : String(groupTasks.length);
        const empty = details.querySelector(".tf-upcoming-empty");
        empty.hidden = groupTasks.length > 0;
        empty.textContent = recoveryRequired
            ? "Saved task data is unavailable."
            : EMPTY_MESSAGES[key];
        list.hidden = groupTasks.length === 0;

        groupTasks.forEach((task, index) => {
            const row = rows.get(task.id) ?? createRow();
            updateRow(row, task, todayKey, dialogsAvailable);
            if (list.children[index] !== row) list.insertBefore(row, list.children[index] ?? null);
        });
    }

    if (focusedGroup && document.activeElement !== focused) {
        if (focused.isConnected && focused.closest("details").open)
            focused.focus({ preventScroll: true });
        else focusedGroup.querySelector("summary").focus();
    }
}
