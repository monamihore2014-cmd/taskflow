import { initializePage } from "../ui/app.js";
import { renderUpcoming } from "../ui/upcoming-renderer.js";
import { StorageService } from "../services/storage-service.js";
import { localDateKey } from "../utils/dates.js";

const { state, feedback, taskDialogs } = initializePage("upcoming");
const container = document.querySelector(".tf-upcoming-groups");
const details = [...container.querySelectorAll("details[data-group]")];
const viewStorage = new StorageService();
const initialOpen = viewStorage.readUpcomingView();
for (const group of details) group.open = initialOpen.includes(group.dataset.group);

let lastOpen = JSON.stringify(initialOpen);
let warned = false;
for (const group of details) {
    group.addEventListener("toggle", () => {
        const open = details.filter((item) => item.open).map((item) => item.dataset.group);
        const snapshot = JSON.stringify(open);
        if (snapshot === lastOpen) return;
        // Even when persistence fails, keep the user's current UI preference.
        lastOpen = snapshot;
        try {
            viewStorage.saveUpcomingView(open);
            warned = false;
        } catch {
            if (!warned)
                feedback.error(
                    "Could not remember expanded groups. You can still use all task actions."
                );
            warned = true;
        }
    });
}

let renderedDate = "";
function render(now = new Date()) {
    renderedDate = localDateKey(now);
    renderUpcoming({
        tasks: state.getTasks(),
        recoveryRequired: state.recoveryRequired,
        dialogsAvailable: Boolean(taskDialogs),
        now
    });
}

container.addEventListener("change", (event) => {
    const checkbox = event.target;
    if (!checkbox.matches("[data-upcoming-complete]")) return;
    const task = state.getTask(checkbox.closest("[data-task-id]")?.dataset.taskId);
    if (!task || state.recoveryRequired || !checkbox.checked || task.completed) {
        render();
        return;
    }
    try {
        state.completeTask(task.id);
    } catch {
        render();
        feedback.error("Could not save the task. The previous task state was kept.");
        return;
    }
    feedback.success("Task completed successfully.");
});

container.addEventListener("click", (event) => {
    const button = event.target.closest("[data-upcoming-action]");
    if (!button || button.disabled || !taskDialogs || state.recoveryRequired) return;
    const id = button.closest("[data-task-id]")?.dataset.taskId;
    if (!state.getTask(id)) return;
    if (button.dataset.upcomingAction === "edit") taskDialogs.openEdit(id, button);
    else if (button.dataset.upcomingAction === "delete") taskDialogs.openDelete(id, button);
});

state.subscribe(() => render());
render();

// Reclassify automatically after local midnight or on return to the tab.
function refreshDate() {
    const now = new Date();
    if (!document.hidden && localDateKey(now) !== renderedDate) render(now);
}
setInterval(refreshDate, 60_000);
document.addEventListener("visibilitychange", refreshDate);
