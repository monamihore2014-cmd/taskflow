import test from "node:test";
import assert from "node:assert/strict";
import { taskDueDate, categoryBadgeClass, taskResultCount } from "../js/ui/task-renderer.js";

const absolute = (date, year = false) =>
    new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        ...(year ? { year: "numeric" } : {}),
        timeZone: "UTC"
    }).format(new Date(date + "T00:00:00Z"));

test("no due date has a clear label and no relative date", () => {
    assert.deepEqual(taskDueDate(null, false, "2026-12-26"), {
        absolute: "No due date",
        relative: "",
        overdue: false
    });
});

test("relative dates handle today and tomorrow", () => {
    assert.deepEqual(taskDueDate("2026-12-26", false, "2026-12-26"), {
        absolute: absolute("2026-12-26"),
        relative: "Due today",
        overdue: false
    });
    assert.equal(taskDueDate("2026-12-27", false, "2026-12-26").relative, "Due tomorrow");
});

test("overdue dates use singular and plural labels", () => {
    assert.deepEqual(taskDueDate("2026-12-25", false, "2026-12-26"), {
        absolute: absolute("2026-12-25"),
        relative: "1 day overdue",
        overdue: true
    });
    const due = taskDueDate("2026-12-23", false, "2026-12-26");
    assert.equal(due.relative, "3 days overdue");
    assert.equal(due.overdue, true);
});

test("future dates include the year when necessary", () => {
    assert.deepEqual(taskDueDate("2027-01-02", false, "2026-12-26"), {
        absolute: absolute("2027-01-02", true),
        relative: "In 7 days",
        overdue: false
    });
});

test("completed tasks do not display misleading overdue text", () => {
    assert.deepEqual(taskDueDate("2026-12-23", true, "2026-12-26"), {
        absolute: absolute("2026-12-23"),
        relative: "",
        overdue: false
    });
});

test("calendar arithmetic counts days across daylight saving changes and leap days", () => {
    assert.equal(taskDueDate("2027-03-15", false, "2027-03-13").relative, "In 2 days");
    assert.equal(taskDueDate("2028-03-01", false, "2028-02-28").relative, "In 2 days");
});

test("category badge classes use an allowlist and a neutral custom fallback", () => {
    for (const name of ["Work", "Study", "Personal", "Health", "Other"]) {
        assert.equal(categoryBadgeClass(name), "tf-category-" + name.toLowerCase());
    }
    assert.equal(categoryBadgeClass("Projects"), "tf-category-custom");
    assert.equal(categoryBadgeClass("constructor"), "tf-category-custom");
    assert.equal(categoryBadgeClass("<script>"), "tf-category-custom");
});

test("result count handles empty, singular and plural task lists", () => {
    assert.equal(taskResultCount(0, 0), "Showing 0 of 0 tasks");
    assert.equal(taskResultCount(1, 1), "Showing 1 of 1 task");
    assert.equal(taskResultCount(2, 5), "Showing 2 of 5 tasks");
});
