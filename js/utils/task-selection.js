// Ephemeral, page-local selection. Hidden or removed tasks are deselected;
// changing sort order preserves selected IDs. No task data is modified.
export class TaskSelection {
    #visible = new Map();
    #selected = new Set();

    reconcile(tasks) {
        this.#visible = new Map(tasks.map((task) => [task.id, task]));
        for (const id of this.#selected) {
            if (!this.#visible.has(id)) this.#selected.delete(id);
        }
    }

    toggle(id, checked) {
        if (!this.#visible.has(id)) return;
        if (checked) this.#selected.add(id);
        else this.#selected.delete(id);
    }

    selectAll(checked) {
        this.#selected = checked ? new Set(this.#visible.keys()) : new Set();
    }

    clear() {
        this.#selected.clear();
    }

    get ids() {
        return [...this.#selected];
    }

    get summary() {
        const count = this.#selected.size;
        const total = this.#visible.size;
        return {
            count,
            allChecked: total > 0 && count === total,
            indeterminate: count > 0 && count < total,
            canComplete: this.ids.some((id) => !this.#visible.get(id).completed)
        };
    }
}
