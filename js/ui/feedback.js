// Shared feedback; all caller-provided strings are rendered as text.
export function createFeedback(root = document.body) {
    const region = document.createElement("div");
    region.className = "tf-feedback toast-container position-fixed bottom-0 end-0 p-3";
    region.innerHTML = `
        <div role="status" aria-live="polite" aria-atomic="true" data-feedback="success"></div>
        <div role="alert" aria-live="assertive" aria-atomic="true" data-feedback="error"></div>
    `;
    root.append(region);

    function clear(slot) {
        const previous = slot.querySelector(".toast");
        if (previous) globalThis.bootstrap?.Toast?.getInstance(previous)?.dispose();
        slot.replaceChildren();
    }

    function show(kind, message, action) {
        const slot = region.querySelector('[data-feedback="' + kind + '"]');
        const toast = document.createElement("div");
        toast.className = "toast tf-feedback-toast";
        let instance;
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
        const previousFocus = document.activeElement;
        function remove() {
            instance?.dispose();
            toast.remove();
        }
        function dismiss() {
            const focusedToast = toast.contains(document.activeElement);
            remove();
            if (focusedToast) {
                if (
                    previousFocus?.isConnected &&
                    previousFocus.getClientRects().length &&
                    !previousFocus.disabled
                ) {
                    previousFocus.focus();
                } else {
                    focusAddTask();
                }
            }
        }
        toast.addEventListener("hidden.bs.toast", dismiss);
        toast.querySelector(".btn-close").addEventListener("click", () => {
            if (instance) instance.hide();
            else dismiss();
        });
        if (action) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "btn btn-outline-primary btn-sm mt-2";
            button.textContent = action.label;
            button.addEventListener("click", () => {
                // Remove the consumed action; modal restores focus to a visible Add Task.
                remove();
                action.run(button);
            });
            toast.querySelector(".toast-body").append(button);
        }
        // Persistent until dismissed or replaced by newer feedback of the same kind.
        clear(slot);
        slot.append(toast);
        if (globalThis.bootstrap?.Toast) {
            instance = globalThis.bootstrap.Toast.getOrCreateInstance(toast, {
                autohide: false,
                animation: false
            });
            instance.show();
        } else {
            toast.classList.add("show");
        }
    }

    return {
        success(message, action) {
            clear(region.querySelector('[data-feedback="error"]'));
            show("success", message, action);
        },
        error(message) {
            show("error", message);
        }
    };
}

export function focusAddTask() {
    const button = [...document.querySelectorAll("[data-add-task]:not(:disabled)")].find(
        (element) => element.getClientRects().length > 0
    );
    button?.focus();
}

// Reusable confirmation content for the shared modal. No browser confirm().
export function renderConfirmation(container, message) {
    const description = document.createElement("p");
    description.className = "mb-0";
    description.textContent = message;
    container.replaceChildren(description);
}
