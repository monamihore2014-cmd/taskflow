import { DEFAULT_PRIORITY, TASK_STATUSES } from "../utils/constants.js";
import {
    ValidationError,
    validateId,
    validateTitle,
    validateDescription,
    validateCategory,
    validatePriority,
    validateDueDate,
    validateTimestamp
} from "../utils/validation.js";
import { localDateKey } from "../utils/dates.js";

const FIELDS = [
    "id",
    "title",
    "description",
    "category",
    "priority",
    "dueDate",
    "completed",
    "completedAt",
    "createdAt",
    "updatedAt"
];

// A validated immutable task snapshot. Use create() for a new task
// and fromJSON() for an existing persisted task.
export class Task {
    #data;

    constructor(data, categories) {
        if (
            !data ||
            typeof data !== "object" ||
            Array.isArray(data) ||
            FIELDS.some(
                (field) =>
                    !Object.prototype.hasOwnProperty.call(data, field) || data[field] === undefined
            )
        ) {
            throw new ValidationError("task", "Incomplete or invalid task record.");
        }

        const record = {
            id: validateId(data.id),
            title: validateTitle(data.title),
            description: validateDescription(data.description),
            category: validateCategory(data.category, categories),
            priority: validatePriority(data.priority),
            dueDate: validateDueDate(data.dueDate),
            completed: data.completed,
            completedAt:
                data.completedAt === null
                    ? null
                    : validateTimestamp(data.completedAt, "completedAt"),
            createdAt: validateTimestamp(data.createdAt, "createdAt"),
            updatedAt: validateTimestamp(data.updatedAt, "updatedAt")
        };

        if (typeof record.completed !== "boolean") {
            throw new ValidationError("completed", "Completion must be true or false.");
        }
        if (record.completed !== (record.completedAt !== null)) {
            throw new ValidationError("completedAt", "Completion and timestamp must agree.");
        }
        if (
            Date.parse(record.updatedAt) < Date.parse(record.createdAt) ||
            (record.completedAt !== null &&
                (Date.parse(record.completedAt) < Date.parse(record.createdAt) ||
                    Date.parse(record.completedAt) > Date.parse(record.updatedAt)))
        ) {
            throw new ValidationError("updatedAt", "Task timestamps are inconsistent.");
        }
        this.#data = Object.freeze(record);
    }

    static create(input, categories) {
        if (!input || typeof input !== "object" || Array.isArray(input)) {
            throw new ValidationError("task", "Invalid task input.");
        }
        const now = new Date().toISOString();
        return new Task(
            {
                id: crypto.randomUUID(),
                title: input.title,
                description: input.description === undefined ? "" : input.description,
                category: input.category,
                priority: input.priority === undefined ? DEFAULT_PRIORITY : input.priority,
                dueDate: input.dueDate === undefined || input.dueDate === "" ? null : input.dueDate,
                completed: false,
                completedAt: null,
                createdAt: now,
                updatedAt: now
            },
            categories
        );
    }

    static fromJSON(data, categories) {
        return new Task(data, categories);
    }

    get id() {
        return this.#data.id;
    }
    get title() {
        return this.#data.title;
    }
    get description() {
        return this.#data.description;
    }
    get category() {
        return this.#data.category;
    }
    get priority() {
        return this.#data.priority;
    }
    get dueDate() {
        return this.#data.dueDate;
    }
    get completed() {
        return this.#data.completed;
    }
    get completedAt() {
        return this.#data.completedAt;
    }
    get createdAt() {
        return this.#data.createdAt;
    }
    get updatedAt() {
        return this.#data.updatedAt;
    }

    get status() {
        if (this.completed) return TASK_STATUSES.COMPLETED;
        if (this.dueDate !== null && this.dueDate < localDateKey()) {
            return TASK_STATUSES.OVERDUE;
        }
        return TASK_STATUSES.ACTIVE;
    }

    toJSON() {
        return { ...this.#data };
    }
}
