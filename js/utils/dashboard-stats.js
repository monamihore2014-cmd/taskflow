import { TASK_PRIORITIES } from "./constants.js";
import { localDateKey } from "./dates.js";

const PRIORITY_ORDER = [...TASK_PRIORITIES].reverse();
export const RECENT_TASK_LIMIT = 5;
export const TODAY_TASK_LIMIT = 5;

export function dashboardGreeting(userName, now = new Date()) {
    const hour = now.getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
    const name = userName.trim();
    return name ? greeting + ", " + name + "!" : greeting + "!";
}

export function dashboardDateLabel(date, short = false) {
    return new Intl.DateTimeFormat(undefined, {
        weekday: short ? "short" : "long",
        day: "numeric",
        month: "short",
        year: "numeric"
    }).format(date);
}

// Pure dashboard projection over validated tasks and categories. All due-date
// comparisons share one local calendar key, including near midnight.
export function getDashboardStats(tasks, categories, now = new Date()) {
    const todayKey = localDateKey(now);
    const priorityCounts = new Map(PRIORITY_ORDER.map((priority) => [priority, 0]));
    const categoryCounts = new Map(categories.map(({ name }) => [name, 0]));
    const todayTasks = [];
    const completedTasks = [];
    let overdue = 0;

    for (const task of tasks) {
        priorityCounts.set(task.priority, priorityCounts.get(task.priority) + 1);
        categoryCounts.set(task.category, categoryCounts.get(task.category) + 1);
        if (task.completed) {
            completedTasks.push(task);
        } else if (task.dueDate === todayKey) {
            todayTasks.push(task);
        } else if (task.dueDate !== null && task.dueDate < todayKey) {
            overdue++;
        }
    }

    const total = tasks.length;
    const completed = completedTasks.length;
    return {
        todayKey,
        total,
        active: total - completed,
        completed,
        overdue,
        dueToday: todayTasks.length,
        completionPercent: total ? Math.round((completed / total) * 100) : 0,
        priorities: [...priorityCounts].map(([label, count]) => ({ label, count })),
        categories: [...categoryCounts].map(([label, count]) => ({ label, count })),
        todayTasks: todayTasks.sort(
            (a, b) => PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority)
        ),
        recentTasks: completedTasks
            .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
            .slice(0, RECENT_TASK_LIMIT)
    };
}
