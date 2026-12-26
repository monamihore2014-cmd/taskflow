// Shared feedback; all caller-provided strings are rendered as text.
export function createFeedback(root = document.body) {
    const region = document.createElement("div");
    region.className = "tf-feedback toast-container position-fixed bottom-0 end-0 p-3";
    region.innerHTML = `
        <div role="status" aria-live="polite" aria-atomic="true" data-feedback="success"></div>
        <div role="alert" aria-live="assertive" aria-atomic="true" data-feedback="error"></div>
    `;
    root.append(region);

    function show(kind, message, action) {
        const slot = region.querySelector('[data-feedback="' + kind + '"]');
        const toast = document.createElement("div");
        toast.className = "toast show tf-feedback-toast";
        toast.innerHTML = `
            <div class="toast-header">
                <strong class="me-auto"></strong>
                <button type="button" class="btn-close" aria-label="Dismiss notification"></button>
            </div>
            <div class="toast-body">
                <p class="mb-0"></p>
            </div>
        `;
        toast.querySelector("strong").textContent = kind === "success" ? "Success" : "Error";
        toast.querySelector("p").textContent = message;
        toast.querySelector(".btn-close").addEventListener("click", () => {
            toast.remove();
            focusAddTask();
        });
        if (action) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "btn btn-outline-primary btn-sm mt-2";
            button.textContent = action.label;
            button.addEventListener("click", () => {
                // Remove the consumed action; modal restores focus to a visible Add Task.
                toast.remove();
                action.run(button);
            });
            toast.querySelector(".toast-body").append(button);
        }
        // Persistent until dismissed or replaced by newer feedback of the same kind.
        slot.replaceChildren(toast);
    }

    return {
        success(message, action) {
            region.querySelector('[data-feedback="error"]').replaceChildren();
            show("success", message, action);
        },
        error(message) { show("error", message); }
    };
}

export function focusAddTask() {
    const button = [...document.querySelectorAll("[data-add-task]:not(:disabled)")]
        .find((element) => element.getClientRects().length > 0);
    button?.focus();
}

// Reusable confirmation content for the shared modal. No browser confirm().
export function renderConfirmation(container, message) {
    const description = document.createElement("p");
    description.className = "mb-0";
    description.textContent = message;
    container.replaceChildren(description);
}