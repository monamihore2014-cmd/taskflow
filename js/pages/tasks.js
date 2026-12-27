import { initializePage } from "../ui/app.js";
import { renderTaskList } from "../ui/task-renderer.js";
import {
    createTaskQuery,
    dashboardTaskQuery,
    isDefaultTaskQuery,
    queryTasks
} from "../utils/task-query.js";

import { StorageService } from "../services/storage-service.js";
import { debounce } from "../utils/debounce.js";
import { TaskSelection } from "../utils/task-selection.js";

const { state, feedback, taskDialogs } = initializePage("tasks");
const elements = {
    list: document.querySelector("#task-list"),
    tableContainer: document.querySelector("#task-table-container"),
    emptyState: document.querySelector("#task-empty-state"),
    emptyTitle: document.querySelector("#task-empty-title"),
    emptyMessage: document.querySelector("#task-empty-message"),
    emptyAdd: document.querySelector("#task-empty-add"),
    emptyClear: document.querySelector("#task-empty-clear"),
    result: document.querySelector("#task-result-count")
};

const controls = {
    search: document.querySelector("#task-search"),
    status: document.querySelector("#task-status"),
    category: document.querySelector("#task-category"),
    priority: document.querySelector("#task-priority"),
    sortBy: document.querySelector("#task-sort"),
    direction: document.querySelector("#task-sort-direction")
};
const filterFields = document.querySelector("#task-query-fields");
const clearButton = document.querySelector("#clear-filters");
const viewStorage = new StorageService();
const entryUrl = new URL(window.location.href);
const linkedQuery = dashboardTaskQuery(entryUrl.searchParams, state.getSettings().defaultSort);
let query = linkedQuery ?? viewStorage.readTasksView(state.getSettings().defaultSort);
// The deep link is a one-time navigation command; normal session restore takes over.
if (linkedQuery && viewStorage.saveTasksView(query, state.getSettings().defaultSort)) {
    entryUrl.searchParams.delete("view");
    window.history.replaceState(window.history.state, "", entryUrl);
}
let previousDefaultSort = state.getSettings().defaultSort;
let categoryNames = null;
const selection = new TaskSelection();
const bulk = {
    all: document.querySelector("#select-all-tasks"),
    count: document.querySelector("#selected-count"),
    complete: document.querySelector("#complete-selected"),
    remove: document.querySelector("#delete-selected"),
    clearCompleted: document.querySelector("#clear-completed")
};

function syncBulkToolbar(allTasks, visibleTasks) {
    const { count, allChecked, indeterminate, canComplete } = selection.summary;
    const unavailable = state.recoveryRequired;
    bulk.all.checked = allChecked;
    bulk.all.indeterminate = indeterminate;
    bulk.all.disabled = unavailable || visibleTasks.length === 0;
    const label = count + " selected";
    if (bulk.count.textContent !== label) bulk.count.textContent = label;
    bulk.complete.disabled = unavailable || !canComplete;
    bulk.remove.disabled = unavailable || !taskDialogs || count === 0;
    bulk.clearCompleted.disabled =
        unavailable || !taskDialogs || !allTasks.some((task) => task.completed);
}

function syncCategories() {
    const names = state.getCategories().map((category) => category.name);
    if (categoryNames === null || JSON.stringify(names) !== JSON.stringify(categoryNames)) {
        const all = new Option("All categories", "");
        const options = names.map((name) => new Option(name, name));
        controls.category.replaceChildren(all, ...options);
        categoryNames = names;
    }
    if (query.category !== "" && !names.includes(query.category)) query.category = "";
}

function syncDefaultSort() {
    const defaults = state.getSettings().defaultSort;
    // Follow changed defaults unless the user has overridden the current sort.
    if (
        query.sortBy === previousDefaultSort.field &&
        query.direction === previousDefaultSort.direction
    ) {
        query.sortBy = defaults.field;
        query.direction = defaults.direction;
    }
    previousDefaultSort = defaults;
}

function syncControls() {
    for (const [key, control] of Object.entries(controls)) {
        // Avoid resetting the cursor in the active search input.
        if (control.value !== query[key]) control.value = query[key];
    }
    controls.search.disabled = state.recoveryRequired;
    filterFields.disabled = state.recoveryRequired;
    clearButton.disabled =
        state.recoveryRequired || isDefaultTaskQuery(query, state.getSettings().defaultSort);
}

function render() {
    syncDefaultSort();
    syncCategories();
    syncControls();
    const allTasks = state.getTasks();
    const visibleTasks = state.recoveryRequired ? [] : queryTasks(allTasks, query);
    selection.reconcile(visibleTasks);
    syncBulkToolbar(allTasks, visibleTasks);
    const focused = elements.list.contains(document.activeElement) ? document.activeElement : null;
    renderTaskList(elements, visibleTasks, {
        totalCount: allTasks.length,
        selectedIds: new Set(selection.ids),
        recoveryRequired: state.recoveryRequired,
        dialogsAvailable: Boolean(taskDialogs)
    });
    // Filtering a completed task can remove the focused row. Sorting can move it.
    if (focused && document.activeElement !== focused) {
        if (focused.isConnected) focused.focus({ preventScroll: true });
        else controls.search.focus();
    }
}

let viewWarningShown = false;
function persistView() {
    const url = new URL(window.location.href);
    if (dashboardTaskQuery(url.searchParams, state.getSettings().defaultSort)) {
        url.searchParams.delete("view");
        window.history.replaceState(window.history.state, "", url);
    }
    if (!viewStorage.saveTasksView(query, state.getSettings().defaultSort) && !viewWarningShown) {
        viewWarningShown = true;
        feedback.error("Filters work now, but could not be remembered for this session.");
    }
}
const renderSearch = debounce(render);
for (const [key, control] of Object.entries(controls)) {
    control.addEventListener(key === "search" ? "input" : "change", () => {
        query[key] = control.value;
        // Persist immediately so a refresh during the debounce still restores input.
        persistView();
        if (key === "search") renderSearch();
        else {
            renderSearch.cancel();
            render();
        }
    });
}

function clearFilters() {
    renderSearch.cancel();
    query = createTaskQuery(state.getSettings().defaultSort);
    persistView();
    render();
    controls.search.focus();
}

clearButton.addEventListener("click", clearFilters);
elements.emptyClear.addEventListener("click", clearFilters);

bulk.all.addEventListener("change", () => {
    if (!bulk.all.disabled) selection.selectAll(bulk.all.checked);
    render();
});

bulk.complete.addEventListener("click", () => {
    if (bulk.complete.disabled) return;
    let changed;
    try {
        changed = state.completeTasks(selection.ids);
    } catch {
        feedback.error("Could not complete the selected tasks. No changes were saved.");
        render();
        return;
    }
    selection.clear();
    render();
    controls.search.focus();
    feedback.success(
        changed.length + (changed.length === 1 ? " task completed." : " tasks completed.")
    );
});

bulk.remove.addEventListener("click", () => {
    if (!bulk.remove.disabled) taskDialogs.openBulkDelete(selection.ids, bulk.remove);
});

bulk.clearCompleted.addEventListener("click", () => {
    if (!bulk.clearCompleted.disabled) {
        const ids = state
            .getTasks()
            .filter((task) => task.completed)
            .map((task) => task.id);
        taskDialogs.openBulkDelete(ids, bulk.clearCompleted, { clearCompleted: true });
    }
});

elements.list.addEventListener("change", (event) => {
    const checkbox = event.target;
    if (checkbox.matches("[data-task-selection]")) {
        if (!state.recoveryRequired) {
            selection.toggle(checkbox.closest("[data-task-id]")?.dataset.taskId, checkbox.checked);
        }
        render();
        return;
    }
    if (!checkbox.matches("[data-task-completion]")) return;
    const id = checkbox.closest("[data-task-id]")?.dataset.taskId;
    const task = state.getTask(id);
    if (!task || state.recoveryRequired) {
        render();
        return;
    }
    const completed = checkbox.checked;
    try {
        if (completed) state.completeTask(id);
        else state.reopenTask(id);
    } catch {
        // A checkbox changes visually before its event; restore committed state.
        render();
        feedback.error("Could not save the task. The previous task state was kept.");
        return;
    }
    if (completed !== task.completed) {
        feedback.success(
            completed ? "Task completed successfully." : "Task reopened successfully."
        );
    }
});

elements.list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-task-action]");
    if (!button || !taskDialogs || button.disabled) return;
    const id = button.closest("[data-task-id]")?.dataset.taskId;
    if (!state.getTask(id)) return;
    switch (button.dataset.taskAction) {
        case "details":
            taskDialogs.openDetails(id, button);
            break;
        case "edit":
            taskDialogs.openEdit(id, button);
            break;
        case "delete":
            taskDialogs.openDelete(id, button);
            break;
    }
});

// Only successful AppState commits trigger list updates.
state.subscribe(() => {
    renderSearch.cancel();
    render();
});
render();

// Recheck local due dates when returning to this page.
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) render();
});
