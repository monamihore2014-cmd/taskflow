import { localDateKey } from "../utils/dates.js";
import { DEFAULT_PRIORITY, TASK_PRIORITIES, TASK_LIMITS } from "../utils/constants.js";
import {
    ValidationError,
    validateTitle,
    validateDescription,
    validateCategory,
    validatePriority,
    validateDueDate
} from "../utils/validation.js";
import { StorageError } from "../services/storage-service.js";
import { focusAddTask, renderConfirmation } from "./feedback.js";

// Pure form boundary: collect all field errors; the domain validates again on save.
export function validateTaskForm(input, categories) {
    const validators = {
        title: () => validateTitle(input.title),
        description: () => validateDescription(input.description),
        category: () => validateCategory(input.category, categories),
        priority: () => validatePriority(input.priority),
        dueDate: () => validateDueDate(input.dueDate === "" ? null : input.dueDate)
    };
    const values = {};
    const errors = {};
    for (const [field, validate] of Object.entries(validators)) {
        try {
            values[field] = validate();
        } catch (error) {
            if (!(error instanceof ValidationError)) throw error;
            errors[field] = error.message;
        }
    }
    return { values, errors };
}

export function createTaskDialogs({ state, feedback, Modal = globalThis.bootstrap?.Modal }) {
    if (!Modal) throw new Error("Bootstrap Modal is unavailable.");

    const dialog = document.createElement("div");
    // One modal, multiple views; switching views does not stack backdrops.
    dialog.className = "modal tf-task-modal";
    dialog.id = "tf-task-dialog";
    dialog.tabIndex = -1;
    dialog.setAttribute("aria-labelledby", "tf-task-dialog-title");
    dialog.setAttribute("aria-hidden", "true");
    dialog.innerHTML = `
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-fullscreen-sm-down">
            <div class="modal-content">
                <div class="modal-header">
                    <h2 class="modal-title fs-5" id="tf-task-dialog-title"></h2>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close dialog"></button>
                </div>
                <div class="modal-body"></div>
                <div class="modal-footer"></div>
            </div>
        </div>
    `;
    document.body.append(dialog);
    const modal = new Modal(dialog);
    const heading = dialog.querySelector(".modal-title");
    const body = dialog.querySelector(".modal-body");
    const footer = dialog.querySelector(".modal-footer");
    let isOpen = false;
    let returnFocus = null;
    let initialFocus = null;

    dialog.addEventListener("shown.bs.modal", () => {
        isOpen = true;
        initialFocus?.focus();
    });
    // Bootstrap's focusin trap cannot intercept focus moving into browser chrome.
    // Wrap at the actual tab boundaries before the browser performs its default action.
    dialog.addEventListener("keydown", (event) => {
        if (!isOpen || event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey)
            return;
        const controls = [
            ...dialog.querySelectorAll("a[href], button, input, select, textarea, [tabindex]")
        ].filter(
            (element) =>
                element.tabIndex >= 0 &&
                !element.matches(":disabled, input[type=hidden]") &&
                !element.closest("[hidden], [inert]") &&
                element.getClientRects().length > 0 &&
                window.getComputedStyle(element).visibility === "visible"
        );
        const first = controls[0];
        const last = controls.at(-1);
        const active = document.activeElement;
        if (
            !first ||
            (event.shiftKey && (active === first || active === dialog)) ||
            (!event.shiftKey && (active === last || active === dialog))
        ) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
            if (!first) dialog.focus();
        }
    });
    dialog.addEventListener("hidden.bs.modal", () => {
        isOpen = false;
        body.replaceChildren();
        footer.replaceChildren();
        if (
            returnFocus?.isConnected &&
            returnFocus.getClientRects().length &&
            !returnFocus.disabled
        ) {
            returnFocus.focus();
        } else {
            focusAddTask();
        }
        returnFocus = null;
    });

    function button(label, classes, onClick) {
        const item = document.createElement("button");
        item.type = "button";
        item.className = "btn " + classes;
        item.textContent = label;
        if (onClick) item.addEventListener("click", onClick);
        footer.append(item);
        return item;
    }

    function show(title, focus, trigger) {
        heading.textContent = title;
        initialFocus = focus;
        if (isOpen) {
            modal.handleUpdate();
            initialFocus?.focus();
        } else {
            returnFocus = trigger ?? document.activeElement;
            modal.show();
        }
    }

    function writable() {
        if (!state.recoveryRequired) return true;
        feedback.error("Saved data needs recovery before tasks can be changed.");
        return false;
    }

    function findTask(id) {
        const task = state.getTask(id);
        if (!task) feedback.error("This task is no longer available.");
        return task;
    }

    function showFailure(error, area) {
        const message =
            error instanceof StorageError
                ? error.code === "STALE_DATA"
                    ? error.message
                    : "Your changes could not be saved. The previous data was kept. Please try again."
                : error instanceof ValidationError
                  ? error.message
                  : "Something went wrong. Please try again.";
        area.textContent = message;
        area.hidden = false;
        area.focus();
        if (!(error instanceof ValidationError)) feedback.error(message);
    }

    function saved(message, task) {
        modal.hide();
        feedback.success(
            message,
            task
                ? {
                      label: "View task",
                      run: (trigger) => openDetails(task.id, trigger)
                  }
                : undefined
        );
    }

    function openForm(task, trigger) {
        if (!writable()) return;
        body.innerHTML = `
            <form id="tf-task-form" novalidate>
                <p class="tf-supporting-text">Required fields are marked with an asterisk (*).</p>
                <div class="tf-form-error alert alert-danger" role="alert" tabindex="-1" hidden></div>
                <div class="mb-3">
                    <label for="tf-task-title" class="form-label">Title *</label>
                    <input id="tf-task-title" name="title" class="form-control" required
                           minlength="${TASK_LIMITS.TITLE_MIN}" maxlength="${TASK_LIMITS.TITLE_MAX}" aria-describedby="tf-error-title">
                    <div id="tf-error-title" class="invalid-feedback"></div>
                </div>
                <div class="mb-3">
                    <label for="tf-task-description" class="form-label">Description</label>
                    <textarea id="tf-task-description" name="description" class="form-control"
                              rows="3" maxlength="${TASK_LIMITS.DESCRIPTION_MAX}" aria-describedby="tf-description-count tf-error-description"></textarea>
                    <p id="tf-description-count" class="form-text mb-0"></p>
                    <div id="tf-error-description" class="invalid-feedback"></div>
                </div>
                <div class="row g-3 mb-3">
                    <div class="col-sm-6">
                        <label for="tf-task-category" class="form-label">Category *</label>
                        <select id="tf-task-category" name="category" class="form-select" required aria-describedby="tf-error-category"></select>
                        <div id="tf-error-category" class="invalid-feedback"></div>
                    </div>
                    <div class="col-sm-6">
                        <label for="tf-task-priority" class="form-label">Priority *</label>
                        <select id="tf-task-priority" name="priority" class="form-select" required aria-describedby="tf-error-priority"></select>
                        <div id="tf-error-priority" class="invalid-feedback"></div>
                    </div>
                </div>
                <div>
                    <label for="tf-task-dueDate" class="form-label">Due date</label>
                    <input id="tf-task-dueDate" name="dueDate" type="date" class="form-control" aria-describedby="tf-due-warning tf-error-dueDate">
                    <p id="tf-due-warning" class="form-text text-warning-emphasis mb-0" role="status" hidden>This date is in the past. The task will be overdue if it is incomplete.</p>
                    <div id="tf-error-dueDate" class="invalid-feedback"></div>
                </div>
            </form>
        `;
        footer.replaceChildren();
        const form = body.querySelector("form");
        const failure = form.querySelector(".tf-form-error");
        const fields = ["title", "description", "category", "priority", "dueDate"];
        const control = (name) => form.elements.namedItem(name);

        function addOption(select, value, label = value) {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = label;
            select.append(option);
        }

        addOption(control("category"), "", "Choose category");
        state.getCategories().forEach(({ name }) => addOption(control("category"), name));
        TASK_PRIORITIES.forEach((priority) => addOption(control("priority"), priority));
        control("title").value = task?.title ?? "";
        control("description").value = task?.description ?? "";
        control("category").value = task?.category ?? "";
        control("priority").value = task?.priority ?? DEFAULT_PRIORITY;
        control("dueDate").value = task?.dueDate ?? "";

        function updateFormHints() {
            form.querySelector("#tf-description-count").textContent =
                control("description").value.length +
                " / " +
                TASK_LIMITS.DESCRIPTION_MAX +
                " characters";
            const dueDate = control("dueDate").value;
            form.querySelector("#tf-due-warning").hidden = !dueDate || dueDate >= localDateKey();
        }
        control("description").addEventListener("input", updateFormHints);
        control("dueDate").addEventListener("input", updateFormHints);
        control("dueDate").addEventListener("change", updateFormHints);
        updateFormHints();

        function fieldError(name, message = "") {
            const input = control(name);
            input.classList.toggle("is-invalid", Boolean(message));
            if (message) input.setAttribute("aria-invalid", "true");
            else input.removeAttribute("aria-invalid");
            form.querySelector("#tf-error-" + name).textContent = message;
        }

        for (const name of fields) {
            const clear = () => fieldError(name);
            control(name).addEventListener("input", clear);
            control(name).addEventListener("change", clear);
        }

        button("Cancel", "btn-outline-secondary", () => modal.hide());
        const submit = button(task ? "Save changes" : "Add task", "btn-primary");
        submit.type = "submit";
        submit.setAttribute("form", form.id);

        form.addEventListener("submit", (event) => {
            event.preventDefault();
            if (submit.disabled) return;
            failure.hidden = true;
            const input = Object.fromEntries(fields.map((name) => [name, control(name).value]));
            const { values, errors } = validateTaskForm(input, state.getCategories());
            if (control("dueDate").validity.badInput) errors.dueDate = "Enter a valid date.";
            fields.forEach((name) => fieldError(name, errors[name]));
            const first = fields.find((name) => errors[name]);
            if (first) {
                control(first).focus();
                return;
            }
            submit.disabled = true;
            let result;
            try {
                result = task ? state.updateTask(task.id, values) : state.createTask(values);
            } catch (error) {
                if (error instanceof ValidationError && fields.includes(error.field)) {
                    fieldError(error.field, error.message);
                    control(error.field).focus();
                } else {
                    showFailure(error, failure);
                }
                submit.disabled = false;
                return;
            }
            saved(task ? "Task updated successfully." : "Task created successfully.", result);
        });
        show(task ? "Edit Task" : "Add Task", control("title"), trigger);
    }

    function openAdd(trigger) {
        openForm(null, trigger);
    }

    function openEdit(id, trigger) {
        const task = findTask(id);
        if (task) openForm(task, trigger);
    }

    function openDetails(id, trigger) {
        const task = findTask(id);
        if (!task) return;
        body.replaceChildren();
        footer.replaceChildren();
        const list = document.createElement("dl");
        list.className = "tf-task-detail-list mb-0";
        const dateTime = (value) => (value ? new Date(value).toLocaleString() : "—");
        const entries = [
            ["Title", task.title],
            ["Description", task.description || "No description"],
            ["Category", task.category],
            ["Priority", task.priority],
            ["Due date", task.dueDate ?? "No due date"],
            ["Status", task.status.charAt(0).toUpperCase() + task.status.slice(1)],
            ["Created", dateTime(task.createdAt)],
            ["Last updated", dateTime(task.updatedAt)],
            ["Completed", dateTime(task.completedAt)]
        ];
        for (const [label, value] of entries) {
            const dt = document.createElement("dt");
            dt.textContent = label;
            const dd = document.createElement("dd");
            dd.textContent = value;
            list.append(dt, dd);
        }
        body.append(list);
        const close = button("Close", "btn-outline-secondary", () => modal.hide());
        button("Edit", "btn-primary", () => openEdit(id)).disabled = state.recoveryRequired;
        button("Delete", "btn-outline-danger", () => openDelete(id, undefined, true)).disabled =
            state.recoveryRequired;
        show("Task Details", close, trigger);
    }

    function openDelete(id, trigger, fromDetails = false) {
        if (!writable()) return;
        const task = findTask(id);
        if (!task) return;
        renderConfirmation(body, 'Delete "' + task.title + '"? This action cannot be undone.');
        const failure = document.createElement("p");
        failure.className = "alert alert-danger mt-3 mb-0";
        failure.setAttribute("role", "alert");
        failure.tabIndex = -1;
        failure.hidden = true;
        body.append(failure);
        footer.replaceChildren();
        const cancel = button("Cancel", "btn-outline-secondary", () => {
            if (fromDetails) openDetails(id);
            else modal.hide();
        });
        const remove = button("Delete task", "btn-danger", () => {
            remove.disabled = true;
            try {
                state.deleteTask(id);
            } catch (error) {
                showFailure(error, failure);
                remove.disabled = false;
                return;
            }
            saved("Task deleted successfully.");
        });
        show("Delete Task", cancel, trigger);
    }

    function openBulkDelete(ids, trigger, { clearCompleted = false } = {}) {
        if (!writable()) return;
        // Capture exact IDs once so changing queries cannot expand the deletion.
        const targets = [...new Set(ids)];
        if (!targets.length) return;
        const count = targets.length;
        const noun = count === 1 ? "task" : "tasks";
        const title = clearCompleted ? "Clear Completed Tasks" : "Delete Selected Tasks";
        renderConfirmation(
            body,
            clearCompleted
                ? "Permanently delete all " +
                      count +
                      " completed " +
                      noun +
                      ", including tasks hidden by filters? This action cannot be undone."
                : "Permanently delete " +
                      count +
                      " selected " +
                      noun +
                      "? This action cannot be undone."
        );
        const failure = document.createElement("p");
        failure.className = "alert alert-danger mt-3 mb-0";
        failure.setAttribute("role", "alert");
        failure.tabIndex = -1;
        failure.hidden = true;
        body.append(failure);
        footer.replaceChildren();
        const cancel = button("Cancel", "btn-outline-secondary", () => modal.hide());
        const remove = button(
            clearCompleted ? "Clear completed" : "Delete selected",
            "btn-danger",
            () => {
                remove.disabled = true;
                failure.hidden = true;
                let deleted;
                try {
                    if (clearCompleted) {
                        const current = state.getTasks().filter((task) => task.completed);
                        const expected = new Set(targets);
                        if (
                            current.length !== count ||
                            current.some((task) => !expected.has(task.id))
                        ) {
                            throw new ValidationError(
                                "ids",
                                "Completed tasks have changed. Cancel and open this confirmation again."
                            );
                        }
                        deleted = state.clearCompletedTasks();
                    } else {
                        deleted = state.deleteTasks(targets);
                    }
                } catch (error) {
                    showFailure(error, failure);
                    remove.disabled = false;
                    return;
                }
                saved(
                    deleted.length + (deleted.length === 1 ? " task deleted." : " tasks deleted.")
                );
            }
        );
        show(title, cancel, trigger);
    }

    return { openAdd, openEdit, openDetails, openDelete, openBulkDelete };
}
