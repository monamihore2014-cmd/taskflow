import { ValidationError } from "../utils/validation.js";
import { renderConfirmation } from "./feedback.js";

function clearError(control, message) {
    control.classList.remove("is-invalid");
    control.removeAttribute("aria-invalid");
    message.textContent = "";
    message.hidden = true;
}

function showError(control, message, text) {
    control.classList.add("is-invalid");
    control.setAttribute("aria-invalid", "true");
    message.textContent = text;
    message.hidden = false;
    control.focus();
}

function failureMessage(cause) {
    return cause instanceof ValidationError
        ? cause.message
        : "Could not save category changes. Your previous data was kept. Please try again.";
}

// Shared inline creation form for Settings and Dashboard.
export function bindCategoryCreation({ state, feedback, root = document }) {
    const byId = (id) => root.getElementById(id);
    const form = byId("category-form");
    const fields = byId("category-fields");
    const input = byId("new-category-name");
    const error = byId("new-category-error");

    function sync(_snapshot, event) {
        fields.disabled = state.recoveryRequired;
        if (
            event?.type === "data-replaced" &&
            (event.kind === "reset" || event.mode === "replace")
        ) {
            input.value = "";
            clearError(input, error);
        }
    }

    function submit(event) {
        event.preventDefault();
        if (state.recoveryRequired) return;
        clearError(input, error);
        try {
            const category = state.createCategory(input.value);
            input.value = "";
            input.focus();
            feedback.success('Category "' + category.name + '" added.');
        } catch (cause) {
            const message = failureMessage(cause);
            showError(input, error, message);
            if (!(cause instanceof ValidationError)) feedback.error(message);
        }
    }

    const onInput = () => clearError(input, error);
    form.addEventListener("submit", submit);
    input.addEventListener("input", onInput);
    sync();
    const unsubscribe = state.subscribe(sync);
    return () => {
        unsubscribe();
        form.removeEventListener("submit", submit);
        input.removeEventListener("input", onInput);
    };
}

function taskLabel(count) {
    return count + (count === 1 ? " task" : " tasks");
}

export function categoryDeletionPreview(state, id) {
    const category = state.getCategories().find((item) => item.id === id && !item.isDefault);
    if (!category) throw new ValidationError("categories", "Custom category not found.");
    const taskIds = state
        .getTasks()
        .filter((task) => task.category === category.name)
        .map((task) => task.id)
        .sort();
    return { category, taskIds };
}

export function confirmCategoryDeletion(state, preview) {
    const current = categoryDeletionPreview(state, preview.category.id);
    if (
        current.category.name !== preview.category.name ||
        current.taskIds.length !== preview.taskIds.length ||
        current.taskIds.some((id, index) => id !== preview.taskIds[index])
    ) {
        throw new ValidationError(
            "categories",
            "This category or its tasks changed. Close the dialog and review the deletion again."
        );
    }
    return state.deleteCategory(current.category.id);
}

// Shared category controls. Rendering and persistence stay separate.
export function createCategoryControls(category, { root = document, disabled = false } = {}) {
    if (category.isDefault) {
        const protectedLabel = root.createElement("span");
        protectedLabel.className = "badge tf-category-other";
        protectedLabel.textContent = "Protected";
        return protectedLabel;
    }

    function action(type, iconName, label, style) {
        const button = root.createElement("button");
        button.type = "button";
        button.className = "btn btn-sm " + style;
        button.dataset.categoryAction = type;
        button.dataset.categoryId = category.id;
        button.setAttribute("aria-label", label + " " + category.name);
        button.title = label + " " + category.name;
        button.disabled = disabled;
        const icon = root.createElement("i");
        icon.className = "bi bi-" + iconName;
        icon.setAttribute("aria-hidden", "true");
        button.append(icon);
        return button;
    }

    const actions = root.createElement("div");
    actions.className = "tf-category-actions";
    actions.append(
        action("rename", "pencil", "Rename category", "btn-outline-primary"),
        action("delete", "trash", "Delete category", "btn-outline-danger")
    );
    return actions;
}

// Both pages use the same delegated, guarded dialogs.
export function bindCategoryActions({
    state,
    feedback,
    list,
    root = document,
    Modal = globalThis.bootstrap?.Modal
}) {
    const input = root.getElementById("new-category-name");
    let editDialog = null;
    let disposeDialog = () => {};

    if (Modal) {
        const dialog = root.createElement("div");
        dialog.className = "modal tf-task-modal";
        dialog.id = "tf-category-dialog";
        dialog.tabIndex = -1;
        dialog.setAttribute("aria-labelledby", "tf-category-dialog-title");
        dialog.setAttribute("aria-hidden", "true");
        dialog.innerHTML = `
            <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-fullscreen-sm-down">
                <div class="modal-content">
                    <div class="modal-header">
                        <h2 class="modal-title fs-5" id="tf-category-dialog-title"></h2>
                        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close dialog"></button>
                    </div>
                    <div class="modal-body"></div>
                    <div class="modal-footer"></div>
                </div>
            </div>`;
        root.body.append(dialog);
        const modal = new Modal(dialog);
        disposeDialog = () => {
            modal.dispose?.();
            dialog.remove();
        };
        const title = dialog.querySelector(".modal-title");
        const body = dialog.querySelector(".modal-body");
        const footer = dialog.querySelector(".modal-footer");
        let trigger = null;
        let initialFocus = null;
        let opened = false;

        dialog.addEventListener("shown.bs.modal", () => initialFocus?.focus());
        dialog.addEventListener("hidden.bs.modal", () => {
            opened = false;
            body.replaceChildren();
            footer.replaceChildren();
            // Renaming replaces the row; deleting removes it. Restore focus by ID.
            const replacement = [...list.querySelectorAll("[data-category-action]")].find(
                (button) =>
                    button.dataset.categoryId === trigger?.id &&
                    button.dataset.categoryAction === trigger?.action
            );
            (replacement && !replacement.disabled ? replacement : input).focus();
            trigger = null;
            initialFocus = null;
        });

        function footerButton(label, style) {
            const button = root.createElement("button");
            button.type = "button";
            button.className = "btn " + style;
            button.textContent = label;
            footer.append(button);
            return button;
        }

        function prepare(category, type, heading) {
            trigger = { id: category.id, action: type };
            opened = true;
            title.textContent = heading;
            body.replaceChildren();
            footer.replaceChildren();
            const cancel = footerButton("Cancel", "btn-outline-secondary");
            cancel.addEventListener("click", () => modal.hide());
            return cancel;
        }

        function showRename(category) {
            prepare(category, "rename", "Rename category");
            body.innerHTML = `
                <form id="tf-category-rename-form" novalidate>
                    <label class="form-label fw-semibold" for="tf-category-rename-name">Category name</label>
                    <input class="form-control" id="tf-category-rename-name" minlength="2" maxlength="30" required aria-describedby="tf-category-rename-error">
                    <p class="text-danger small mt-1 mb-0" id="tf-category-rename-error" role="alert" hidden></p>
                    <p class="tf-supporting-text mt-2 mb-0">All tasks using this category will receive the new name.</p>
                </form>`;
            const renameForm = body.querySelector("form");
            const renameInput = body.querySelector("input");
            const renameError = body.querySelector("#tf-category-rename-error");
            renameInput.value = category.name;
            const save = footerButton("Save category", "btn-primary");
            save.type = "submit";
            save.setAttribute("form", renameForm.id);
            renameInput.addEventListener("input", () => clearError(renameInput, renameError));
            renameForm.addEventListener("submit", (event) => {
                event.preventDefault();
                if (save.disabled) return;
                save.disabled = true;
                try {
                    const current = state.getCategories().find((item) => item.id === category.id);
                    if (!current || current.name !== category.name) {
                        throw new ValidationError(
                            "categories",
                            "This category changed. Close the dialog and try again."
                        );
                    }
                    const result = state.renameCategory(category.id, renameInput.value);
                    modal.hide();
                    feedback.success(
                        result.category.name === category.name
                            ? "Category name unchanged."
                            : 'Category renamed to "' +
                                  result.category.name +
                                  '". ' +
                                  taskLabel(result.updatedCount) +
                                  " updated."
                    );
                } catch (cause) {
                    const message = failureMessage(cause);
                    showError(renameInput, renameError, message);
                    if (!(cause instanceof ValidationError)) feedback.error(message);
                    save.disabled = false;
                }
            });
            initialFocus = renameInput;
            modal.show();
        }

        function showDelete(category) {
            const preview = categoryDeletionPreview(state, category.id);
            const cancel = prepare(category, "delete", "Delete category");
            renderConfirmation(
                body,
                'Delete "' +
                    category.name +
                    '"? ' +
                    taskLabel(preview.taskIds.length) +
                    " will be moved to Other. No tasks will be deleted."
            );
            const failure = root.createElement("p");
            failure.className = "alert alert-danger mt-3 mb-0";
            failure.setAttribute("role", "alert");
            failure.tabIndex = -1;
            failure.hidden = true;
            body.append(failure);
            const remove = footerButton("Delete category", "btn-danger");
            remove.addEventListener("click", () => {
                if (remove.disabled) return;
                remove.disabled = true;
                try {
                    const result = confirmCategoryDeletion(state, preview);
                    modal.hide();
                    feedback.success(
                        'Category "' +
                            result.category.name +
                            '" deleted. ' +
                            taskLabel(result.reassignedCount) +
                            " moved to Other."
                    );
                } catch (cause) {
                    const message = failureMessage(cause);
                    failure.textContent = message;
                    failure.hidden = false;
                    failure.focus();
                    if (!(cause instanceof ValidationError)) feedback.error(message);
                    remove.disabled = false;
                }
            });
            initialFocus = cancel;
            modal.show();
        }

        editDialog = (category, type) => {
            if (opened) return;
            if (type === "rename") showRename(category);
            else if (type === "delete") showDelete(category);
        };
    }

    function onAction(event) {
        const button = event.target.closest("[data-category-action]");
        if (
            !button ||
            !list.contains(button) ||
            button.disabled ||
            state.recoveryRequired ||
            !editDialog
        )
            return;
        const category = state
            .getCategories()
            .find((item) => item.id === button.dataset.categoryId);
        if (!category || category.isDefault) return;
        editDialog(category, button.dataset.categoryAction);
    }
    list.addEventListener("click", onAction);
    return () => {
        list.removeEventListener("click", onAction);
        disposeDialog();
    };
}

// Settings owns its list; AppState owns every category write.
export function bindCategorySettings({
    state,
    feedback,
    root = document,
    Modal = globalThis.bootstrap?.Modal
}) {
    const list = root.getElementById("category-list");
    let rendered = null;
    function render({ categories }) {
        const signature = JSON.stringify([categories, state.recoveryRequired]);
        if (signature === rendered) return;
        rendered = signature;
        list.replaceChildren(
            ...categories.map((category) => {
                const row = root.createElement("li");
                row.className = "tf-settings-category";
                const icon = root.createElement("i");
                icon.className = "bi bi-" + (category.isDefault ? "lock" : "tag");
                icon.setAttribute("aria-hidden", "true");
                const name = root.createElement("span");
                name.className = "tf-category-name";
                name.textContent = category.name;
                row.append(
                    icon,
                    name,
                    createCategoryControls(category, {
                        root,
                        disabled: state.recoveryRequired || !Modal
                    })
                );
                return row;
            })
        );
    }
    const unbindActions = bindCategoryActions({ state, feedback, list, root, Modal });
    const unbindCreation = bindCategoryCreation({ state, feedback, root });
    render(state.getSnapshot());
    const unsubscribe = state.subscribe(render);
    return () => {
        unbindActions();
        unbindCreation();
        unsubscribe();
    };
}
