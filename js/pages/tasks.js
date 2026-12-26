import { initializePage } from "../ui/app.js";
import { renderTaskList } from "../ui/task-renderer.js";

const { state, feedback, taskDialogs } = initializePage("tasks");
const elements = {
    list: document.querySelector("#task-list"),
    tableContainer: document.querySelector("#task-table-container"),
    emptyState: document.querySelector("#task-empty-state"),
    emptyTitle: document.querySelector("#task-empty-title"),
    emptyMessage: document.querySelector("#task-empty-message"),
    emptyAdd: document.querySelector("#task-empty-add"),
    result: document.querySelector("#task-result-count")
};

function render() {
    // AppState returns validated Task instances with derived status.
    renderTaskList(elements, state.getTasks(), {
        recoveryRequired: state.recoveryRequired,
        dialogsAvailable: Boolean(taskDialogs)
    });
}

elements.list.addEventListener("change", (event) => {
    const checkbox = event.target;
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
        feedback.success(completed ? "Task completed successfully." : "Task reopened successfully.");
    }
});

elements.list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-task-action]");
    if (!button || !taskDialogs || button.disabled) return;
    const id = button.closest("[data-task-id]")?.dataset.taskId;
    if (!state.getTask(id)) return;
    switch (button.dataset.taskAction) {
        case "details": taskDialogs.openDetails(id, button); break;
        case "edit": taskDialogs.openEdit(id, button); break;
        case "delete": taskDialogs.openDelete(id, button); break;
    }
});

// Only successful AppState commits trigger list updates.
state.subscribe(render);
render();

// Recheck local due dates when returning to this page.
document.addEventListener("visibilitychange", () => {
    if (!document.hidden) render();
});