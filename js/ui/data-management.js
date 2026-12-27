import { RESET_CONFIRMATION } from "../utils/data-management.js";
import { ValidationError } from "../utils/validation.js";
import { localDateKey } from "../utils/dates.js";

export function downloadBackup(text, now = new Date(), root = document) {
    const url = URL.createObjectURL(new Blob([text], { type: "application/json;charset=utf-8" }));
    const link = root.createElement("a");
    link.href = url;
    link.download = "taskflow-backup-" + localDateKey(now) + ".json";
    root.body.append(link);
    try {
        link.click();
    } finally {
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

function operationError(error) {
    if (error instanceof ValidationError || error?.code === "STALE_DATA") return error.message;
    return "Could not save the changes. Your previous data was kept. Please try again.";
}

function fileError(error) {
    return error instanceof ValidationError
        ? error.message
        : "Could not read the selected file. Choose a valid TaskFlow backup.";
}

export function bindDataManagement({
    state,
    feedback,
    root = document,
    Modal = globalThis.bootstrap?.Modal
}) {
    const byId = (id) => root.getElementById(id);
    const fields = byId("data-fields"),
        file = byId("import-file"),
        note = byId("data-recovery-note");
    const exportButton = byId("export-data"),
        importButton = byId("import-data");
    const sampleButton = byId("load-sample-data"),
        resetButton = byId("reset-app");
    let reading = false,
        opened = false,
        trigger = null,
        plan = null;
    let initialFocus = null,
        committing = false,
        imported = null;

    function sync() {
        fields.disabled = false;
        exportButton.disabled = state.recoveryRequired;
        importButton.disabled = !Modal || reading;
        sampleButton.disabled = !Modal || reading || state.recoveryRequired;
        resetButton.disabled = !Modal || reading;
        note.hidden = !state.recoveryRequired;
    }

    exportButton.addEventListener("click", () => {
        if (state.recoveryRequired) return;
        try {
            downloadBackup(state.exportData(), new Date(), root);
            feedback.success("Backup download started.");
        } catch {
            feedback.error("Could not download the backup. Please try again.");
        }
    });

    if (!Modal) {
        sync();
        return state.subscribe(sync);
    }

    const dialog = root.createElement("div");
    dialog.className = "modal tf-task-modal";
    dialog.id = "tf-data-dialog";
    dialog.tabIndex = -1;
    dialog.setAttribute("aria-labelledby", "tf-data-dialog-title");
    dialog.setAttribute("aria-hidden", "true");
    // Static markup only. Backup contents and errors are inserted as text.
    dialog.innerHTML = `
        <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable modal-fullscreen-sm-down">
            <div class="modal-content">
                <div class="modal-header">
                    <h2 class="modal-title fs-5" id="tf-data-dialog-title"></h2>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close dialog"></button>
                </div>
                <div class="modal-body"></div>
                <div class="modal-footer"></div>
            </div>
        </div>`;
    root.body.append(dialog);
    const modal = new Modal(dialog);
    const title = dialog.querySelector(".modal-title"),
        body = dialog.querySelector(".modal-body");
    const footer = dialog.querySelector(".modal-footer");
    let confirm, failure, cancel;

    dialog.addEventListener("shown.bs.modal", () => initialFocus?.focus());
    dialog.addEventListener("hidden.bs.modal", () => {
        opened = false;
        plan = imported = null;
        body.replaceChildren();
        footer.replaceChildren();
        trigger?.focus();
        trigger = initialFocus = null;
    });

    function paragraph(text, className = "mb-3") {
        const p = root.createElement("p");
        p.className = className;
        p.textContent = text;
        body.append(p);
        return p;
    }

    function setup(heading, action, button, destructive = false) {
        opened = true;
        trigger = button;
        title.textContent = heading;
        body.replaceChildren();
        footer.replaceChildren();
        cancel = root.createElement("button");
        cancel.type = "button";
        cancel.className = "btn btn-outline-secondary";
        cancel.textContent = "Cancel";
        cancel.addEventListener("click", () => modal.hide());
        confirm = root.createElement("button");
        confirm.type = "button";
        confirm.id = "tf-data-confirm";
        confirm.className = "btn " + (destructive ? "btn-danger" : "btn-primary");
        confirm.textContent = action;
        footer.append(cancel, confirm);
        failure = root.createElement("p");
        failure.className = "alert alert-danger mt-3 mb-0";
        failure.setAttribute("role", "alert");
        failure.tabIndex = -1;
        failure.hidden = true;
        initialFocus = cancel;
    }

    function fail(message) {
        failure.textContent = message;
        failure.hidden = false;
        failure.focus();
    }

    function summary(element, value) {
        element.textContent =
            value.tasks +
            " tasks (" +
            value.completed +
            " completed), " +
            value.categories +
            " categories (" +
            value.customCategories +
            " custom)";
    }

    function commit(confirmation = "") {
        if (committing || !plan) return;
        committing = true;
        confirm.disabled = true;
        failure.hidden = true;
        try {
            const kind = plan.kind;
            const result = state.confirmDataChange(plan, confirmation);
            modal.hide();
            if (result.cleanupFailures.length) {
                feedback.error(
                    "TaskFlow data was reset, but some temporary cache or view settings could not be cleared."
                );
            } else {
                feedback.success(
                    kind === "import"
                        ? "Backup imported successfully."
                        : kind === "sample"
                          ? "Sample tasks added successfully."
                          : "TaskFlow reset to default settings."
                );
            }
        } catch (error) {
            fail(operationError(error));
            confirm.disabled = false;
        } finally {
            committing = false;
        }
    }

    function showImport(backup, filename) {
        setup("Import backup", "Import data", importButton);
        imported = backup;
        paragraph("Review the backup and choose how to restore it.");
        const fileLabel = paragraph(filename, "fw-semibold text-break mb-1");
        fileLabel.id = "tf-import-filename";
        const incoming = paragraph("", "tf-supporting-text mb-3");
        incoming.id = "tf-import-incoming";
        body.insertAdjacentHTML(
            "beforeend",
            `
            <fieldset class="mb-3">
                <legend class="fs-6 fw-semibold">Import mode</legend>
                <div class="form-check">
                    <input class="form-check-input" type="radio" name="tf-import-mode" id="tf-import-merge" value="merge">
                    <label class="form-check-label" for="tf-import-merge">Merge with existing data</label>
                </div>
                <div class="form-check">
                    <input class="form-check-input" type="radio" name="tf-import-mode" id="tf-import-replace" value="replace">
                    <label class="form-check-label" for="tf-import-replace">Replace existing data</label>
                </div>
            </fieldset>
            <div class="form-check mb-3" id="tf-import-settings-wrap">
                <input type="checkbox" class="form-check-input" id="tf-import-settings">
                <label class="form-check-label" for="tf-import-settings">Use settings from backup</label>
            </div>
            <div class="border rounded p-3" aria-live="polite">
                <p class="fw-semibold mb-1">Current data</p>
                <p id="tf-import-before" class="tf-supporting-text mb-3"></p>
                <p class="fw-semibold mb-2">After import</p>
                <p id="tf-import-result" class="mb-2"></p>
                <p id="tf-import-collisions" class="tf-supporting-text mb-0"></p>
            </div>
            <p id="tf-import-warning" class="alert alert-warning mt-3 mb-0" hidden></p>
        `
        );
        body.append(failure);
        const merge = byId("tf-import-merge"),
            replace = byId("tf-import-replace");
        const settings = byId("tf-import-settings"),
            wrap = byId("tf-import-settings-wrap");
        const warning = byId("tf-import-warning");
        merge.disabled = state.recoveryRequired;
        merge.checked = !state.recoveryRequired;
        replace.checked = state.recoveryRequired;
        function preview() {
            plan = null;
            const mode = replace.checked ? "replace" : "merge";
            wrap.hidden = mode === "replace";
            confirm.disabled = true;
            failure.hidden = true;
            try {
                plan = state.previewImport(imported, {
                    mode,
                    useImportedSettings: settings.checked
                });
                summary(incoming, plan.incoming);
                if (plan.recovery)
                    byId("tf-import-before").textContent =
                        "Unavailable — saved data needs recovery.";
                else summary(byId("tf-import-before"), plan.before);
                summary(byId("tf-import-result"), plan.after);
                byId("tf-import-collisions").textContent =
                    mode === "merge"
                        ? plan.taskIdCollisions +
                          " task ID collisions; " +
                          plan.categoryMatches +
                          " custom category name matches; " +
                          plan.categoryIdCollisions +
                          " category ID collisions."
                        : "Tasks, categories and settings will be restored from the backup.";
                warning.hidden = mode !== "replace";
                warning.textContent = plan.recovery
                    ? "Unreadable saved TaskFlow data will be overwritten by the backup."
                    : "Replace removes all existing tasks, custom categories and preferences. Export a backup first if needed.";
                confirm.className = "btn " + (mode === "replace" ? "btn-danger" : "btn-primary");
                confirm.textContent = mode === "replace" ? "Replace data" : "Merge data";
                confirm.disabled = false;
            } catch (error) {
                fail(operationError(error));
            }
        }
        [merge, replace, settings].forEach((input) => input.addEventListener("change", preview));
        confirm.addEventListener("click", () => commit());
        preview();
        modal.show();
    }

    importButton.addEventListener("click", () => {
        if (reading || opened) return;
        file.value = "";
        file.click();
    });
    file.addEventListener("change", async () => {
        const selected = file.files?.[0];
        if (!selected || reading || opened) return;
        reading = true;
        sync();
        try {
            showImport(await state.readBackup(selected), selected.name);
        } catch (error) {
            feedback.error(fileError(error));
        } finally {
            reading = false;
            file.value = "";
            sync();
        }
    });

    sampleButton.addEventListener("click", () => {
        if (opened || reading || state.recoveryRequired) return;
        try {
            const preview = state.previewSampleData();
            setup("Load sample data", "Add sample tasks", sampleButton);
            plan = preview;
            paragraph(
                "Add " +
                    plan.incoming.tasks +
                    " demo tasks to your existing list. Current tasks, categories and preferences will be kept."
            );
            paragraph("Loading sample data again adds another copy.", "tf-supporting-text mb-0");
            body.append(failure);
            confirm.addEventListener("click", () => commit());
            modal.show();
        } catch (error) {
            feedback.error(operationError(error));
        }
    });

    resetButton.addEventListener("click", () => {
        if (opened || reading) return;
        try {
            const preview = state.previewReset();
            setup("Reset TaskFlow", "Reset app", resetButton, true);
            plan = preview;
            paragraph(
                state.recoveryRequired
                    ? "Unreadable saved TaskFlow data will be replaced with defaults. This cannot be undone."
                    : "This permanently removes all " +
                          plan.before.tasks +
                          " tasks, custom categories and personal preferences. Export a backup first if needed."
            );
            paragraph(
                "The five default categories and default settings will be restored. Other websites' and applications' data will not be cleared."
            );
            body.insertAdjacentHTML(
                "beforeend",
                `
                <label class="form-label fw-semibold" for="tf-reset-confirmation">Type RESET to confirm</label>
                <input class="form-control" id="tf-reset-confirmation" autocomplete="off" spellcheck="false" aria-describedby="tf-reset-help">
                <p id="tf-reset-help" class="tf-supporting-text mt-1 mb-0">This action cannot be undone.</p>
            `
            );
            body.append(failure);
            const input = byId("tf-reset-confirmation");
            confirm.disabled = true;
            input.addEventListener("input", () => {
                confirm.disabled = input.value !== RESET_CONFIRMATION;
            });
            confirm.addEventListener("click", () => commit(input.value));
            modal.show();
        } catch (error) {
            feedback.error(operationError(error));
        }
    });

    sync();
    return state.subscribe(sync);
}
