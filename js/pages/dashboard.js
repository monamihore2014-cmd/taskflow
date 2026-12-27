import { initializePage } from "../ui/app.js";
import { renderDashboard } from "../ui/dashboard-renderer.js";
import { ApiService } from "../services/api-service.js";
import { ApiCache } from "../services/api-cache.js";
import { QuoteService } from "../services/quote-service.js";
import { WeatherService } from "../services/weather-service.js";
import { createWidgetController, renderWidget } from "../ui/dashboard-widgets.js";
import { bindCategoryActions, bindCategoryCreation } from "../ui/category-settings.js";
import { localDateKey } from "../utils/dates.js";

const { state, feedback } = initializePage("dashboard");
let clockKey = "";
const api = new ApiService();
const cache = new ApiCache();
const widgets = createWidgetController({
    quoteService: new QuoteService({ api, cache }),
    weatherService: new WeatherService({ api, cache }),
    render: renderWidget
});
document
    .getElementById("dashboard-new-quote")
    .addEventListener("click", () => widgets.refresh("quote"));
document
    .getElementById("dashboard-refresh-weather")
    .addEventListener("click", () => widgets.refresh("weather"));

function render(now = new Date()) {
    clockKey = localDateKey(now) + ":" + now.getHours();
    renderDashboard({
        tasks: state.getTasks(),
        categories: state.getCategories(),
        settings: state.getSettings(),
        recoveryRequired: state.recoveryRequired,
        now
    });
    widgets.sync(state.getSettings(), state.recoveryRequired);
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

bindCategoryCreation({ state, feedback });
bindCategoryActions({
    state,
    feedback,
    list: document.getElementById("dashboard-category-list")
});
state.subscribe(() => render());
render();

// Refresh the greeting and due-date buckets if the page stays open overnight.
function refreshClock() {
    const now = new Date();
    if (document.hidden) return;
    if (clockKey !== localDateKey(now) + ":" + now.getHours()) render(now);
    else widgets.sync(state.getSettings(), state.recoveryRequired);
}
setInterval(refreshClock, 60_000);
document.addEventListener("visibilitychange", refreshClock);
