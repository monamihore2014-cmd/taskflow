import { initializePage } from "../ui/app.js";
import { renderDashboard } from "../ui/dashboard-renderer.js";
import { localDateKey } from "../utils/dates.js";

const { state, feedback } = initializePage("dashboard");
let clockKey = "";

function render(now = new Date()) {
    clockKey = localDateKey(now) + ":" + now.getHours();
    renderDashboard({
        tasks: state.getTasks(),
        categories: state.getCategories(),
        settings: state.getSettings(),
        recoveryRequired: state.recoveryRequired,
        now
    });
}

document.querySelector(".tf-dashboard-grid").addEventListener("change", (event) => {
    const input = event.target;
    if (!input.matches("[data-dashboard-task]")) return;
    const task = state.getTask(input.dataset.dashboardTask);
    if (!task || state.recoveryRequired) {
        render();
        return;
    }
    const completed = input.checked;
    if (task.completed === completed) return;
    try {
        if (completed) state.completeTask(task.id);
        else state.reopenTask(task.id);
    } catch {
        render();
        feedback.error("Could not save the task. The previous task state was kept.");
        return;
    }
    feedback.success(completed ? "Task completed successfully." : "Task reopened successfully.");
});

state.subscribe(() => render());
render();

// Refresh the greeting and due-date buckets if the page stays open overnight.
function refreshClock() {
    const now = new Date();
    if (!document.hidden && clockKey !== localDateKey(now) + ":" + now.getHours()) render(now);
}
setInterval(refreshClock, 60_000);
document.addEventListener("visibilitychange", refreshClock);