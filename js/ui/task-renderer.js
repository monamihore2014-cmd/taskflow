import { localDateKey } from "../utils/dates.js";

const CATEGORY_STYLES = new Map([
    ["Work", "work"],
    ["Study", "study"],
    ["Personal", "personal"],
    ["Health", "health"],
    ["Other", "other"]
]);
const STATUS_LABELS = new Map([
    ["active", "Active"],
    ["completed", "Completed"],
    ["overdue", "Overdue"]
]);
const DAY_MS = 24 * 60 * 60 * 1000;

// Use UTC only for calendar arithmetic and formatting, not for today's local date.
export function taskDueDate(dueDate, completed, today = localDateKey()) {
    if (dueDate === null) {
        return { absolute: "No due date", relative: "", overdue: false };
    }
    const date = new Date(dueDate + "T00:00:00.000Z");
    const absolute = new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        ...(dueDate.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
        timeZone: "UTC"
    }).format(date);

    if (completed) return { absolute, relative: "", overdue: false };

    const days = Math.round((date.getTime() - Date.parse(today + "T00:00:00.000Z")) / DAY_MS);
    let relative;
    if (days === 0) relative = "Due today";
    else if (days === 1) relative = "Due tomorrow";
    else if (days === -1) relative = "1 day overdue";
    else if (days < 0) relative = Math.abs(days) + " days overdue";
    else relative = "In " + days + " days";

    return { absolute, relative, overdue: days < 0 };
}

export function categoryBadgeClass(category) {
    return "tf-category-" + (CATEGORY_STYLES.get(category) ?? "custom");
}

export function taskResultCount(visible, total) {
    return "Showing " + visible + " of " + total + (total === 1 ? " task" : " tasks");
}

// Fixed application markup only. Never include task text or IDs in innerHTML.
function createRow() {
    const row = document.createElement("tr");
    row.setAttribute("role", "row");
    row.innerHTML = `
        <td role="cell" class="tf-task-selection">
            <label class="d-flex align-items-center gap-2">
                <input type="checkbox" class="form-check-input m-0" data-task-selection disabled>
                <span class="d-xl-none">Select</span>
            </label>
        </td>
        <td role="cell" class="tf-task-completion">
            <label class="d-flex align-items-center gap-2">
                <input type="checkbox" class="form-check-input m-0" data-task-completion>
                <span class="d-xl-none">Done</span>
            </label>
        </td>
        <td role="cell" class="tf-task-title fw-semibold"></td>
        <td role="cell" class="tf-task-category"><span class="badge"></span></td>
        <td role="cell" class="tf-task-priority"><span class="badge"></span></td>
        <td role="cell" class="tf-task-date">
            <time hidden></time><span data-no-due-date hidden></span>
            <small class="tf-supporting-text" data-relative-date hidden></small>
        </td>
        <td role="cell" class="tf-task-status"><span class="badge"></span></td>
        <td role="cell">
            <div class="tf-task-actions">
                <button type="button" class="btn btn-outline-secondary btn-sm" data-task-action="details">
                    <i class="bi bi-eye" aria-hidden="true"></i>
                    <span class="d-xl-none">Details</span>
                </button>
                <button type="button" class="btn btn-outline-primary btn-sm" data-task-action="edit">
                    <i class="bi bi-pencil" aria-hidden="true"></i>
                    <span class="d-xl-none">Edit</span>
                </button>
                <button type="button" class="btn btn-outline-danger btn-sm" data-task-action="delete">
                    <i class="bi bi-trash" aria-hidden="true"></i>
                    <span class="d-xl-none">Delete</span>
                </button>
            </div>
        </td>
    `;
    return row;
}

function updateRow(row, task, { recoveryRequired, dialogsAvailable, today, selectedIds }) {
    row.dataset.taskId = task.id;
    const selection = row.querySelector("[data-task-selection]");
    selection.setAttribute("aria-label", "Select " + task.title);
    selection.checked = selectedIds.has(task.id);
    selection.disabled = recoveryRequired;

    const completion = row.querySelector("[data-task-completion]");
    completion.checked = task.completed;
    completion.disabled = recoveryRequired;
    completion.setAttribute("aria-label", (task.completed ? "Reopen " : "Complete ") + task.title);
    row.querySelector(".tf-task-title").textContent = task.title;

    const category = row.querySelector(".tf-task-category .badge");
    category.className = "badge " + categoryBadgeClass(task.category);
    category.textContent = task.category;

    const priority = row.querySelector(".tf-task-priority .badge");
    priority.className = "badge tf-priority-" + task.priority.toLowerCase();
    priority.textContent = task.priority;

    const due = taskDueDate(task.dueDate, task.completed, today);
    const time = row.querySelector("time");
    const noDueDate = row.querySelector("[data-no-due-date]");
    time.hidden = task.dueDate === null;
    noDueDate.hidden = task.dueDate !== null;
    if (task.dueDate === null) {
        time.removeAttribute("datetime");
        time.textContent = "";
        noDueDate.textContent = due.absolute;
    } else {
        time.dateTime = task.dueDate;
        time.textContent = due.absolute;
        noDueDate.textContent = "";
    }
    const relative = row.querySelector("[data-relative-date]");
    relative.textContent = due.relative;
    relative.hidden = !due.relative;
    relative.className = due.overdue ? "tf-task-overdue" : "tf-supporting-text";

    const status = row.querySelector(".tf-task-status .badge");
    const statusKey = task.status;
    status.className = "badge tf-status-" + statusKey;
    status.textContent = STATUS_LABELS.get(statusKey);

    for (const button of row.querySelectorAll("[data-task-action]")) {
        const action = button.dataset.taskAction;
        const label =
            action === "details" ? "Details for " : action === "edit" ? "Edit " : "Delete ";
        button.setAttribute("aria-label", label + task.title);
        button.title = label + task.title;
        button.disabled = !dialogsAvailable || (action !== "details" && recoveryRequired);
    }
}

// A single responsive table; CSS turns its rows into cards at smaller widths.
// Reuse rows by ID so committed edits retain the same action buttons and focus.
export function renderTaskList(
    { list, tableContainer, emptyState, emptyTitle, emptyMessage, emptyAdd, emptyClear, result },
    tasks,
    {
        recoveryRequired = false,
        dialogsAvailable = true,
        totalCount = tasks.length,
        selectedIds = new Set()
    } = {}
) {
    const visibleTasks = recoveryRequired ? [] : tasks;
    const today = localDateKey();
    const rows = new Map([...list.children].map((row) => [row.dataset.taskId, row]));
    const ids = new Set(visibleTasks.map((task) => task.id));

    for (const [id, row] of rows) {
        if (!ids.has(id)) row.remove();
    }

    visibleTasks.forEach((task, index) => {
        const row = rows.get(task.id) ?? createRow();
        updateRow(row, task, { recoveryRequired, dialogsAvailable, today, selectedIds });
        if (list.children[index] !== row) {
            list.insertBefore(row, list.children[index] ?? null);
        }
    });

    const empty = visibleTasks.length === 0;
    tableContainer.hidden = empty;
    emptyState.hidden = !empty;
    const noMatch = empty && totalCount > 0 && !recoveryRequired;
    emptyTitle.textContent = recoveryRequired
        ? "Tasks unavailable"
        : noMatch
          ? "No matching tasks"
          : "No tasks yet";
    emptyMessage.textContent = recoveryRequired
        ? "Saved tasks could not be loaded. Recover your saved data before making changes."
        : noMatch
          ? "Try a different search or clear your filters."
          : "Add your first task to start organizing your day.";
    emptyAdd.hidden = recoveryRequired || noMatch || !dialogsAvailable;
    emptyClear.hidden = !noMatch;
    if (recoveryRequired) result.textContent = "Task count unavailable";
    else result.textContent = taskResultCount(visibleTasks.length, totalCount);
}
