import { TASK_PRIORITIES, UPCOMING_GROUP_KEYS } from "./constants.js";
import { localDateKey } from "./dates.js";

const DAY_MS = 86_400_000;

// Calendar strings represent dates, not local instants. UTC arithmetic avoids
// daylight-saving transitions of 23 or 25 hours and handles leap/year changes.
function calendarTime(key) {
    const value = Date.parse(key + "T00:00:00.000Z");
    if (!Number.isFinite(value) || new Date(value).toISOString().slice(0, 10) !== key) {
        throw new TypeError("Expected a valid calendar date key.");
    }
    return value;
}

export function calendarDayDifference(dateKey, fromKey) {
    return (calendarTime(dateKey) - calendarTime(fromKey)) / DAY_MS;
}

export function daysUntilWeekEnd(todayKey) {
    // Monday–Sunday local calendar week; Sunday is the last day.
    return (7 - new Date(calendarTime(todayKey)).getUTCDay()) % 7;
}

export function upcomingGroup(dueDate, todayKey) {
    if (dueDate === null) return "no-due-date";
    const days = calendarDayDifference(dueDate, todayKey);
    if (days < 0) return "overdue";
    if (days === 0) return "today";
    if (days === 1) return "tomorrow";
    return days <= daysUntilWeekEnd(todayKey) ? "this-week" : "later";
}

function compare(a, b) {
    return a < b ? -1 : a > b ? 1 : 0;
}

function compareTasks(a, b) {
    // Soonest first, then highest priority, oldest creation and stable ID.
    return (
        compare(a.dueDate ?? "", b.dueDate ?? "") ||
        TASK_PRIORITIES.indexOf(b.priority) - TASK_PRIORITIES.indexOf(a.priority) ||
        compare(a.createdAt, b.createdAt) ||
        compare(a.id, b.id)
    );
}

// One local date reference for the entire projection. Completed tasks never
// enter any group. Group arrays are new, and the Task snapshots are unchanged.
export function groupUpcomingTasks(tasks, now = new Date()) {
    const todayKey = localDateKey(now);
    const groups = Object.fromEntries(UPCOMING_GROUP_KEYS.map((key) => [key, []]));
    for (const task of tasks) {
        if (!task.completed) groups[upcomingGroup(task.dueDate, todayKey)].push(task);
    }
    for (const key of UPCOMING_GROUP_KEYS) groups[key].sort(compareTasks);
    return { todayKey, groups };
}
