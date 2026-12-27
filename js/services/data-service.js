import { createDefaultData } from "../utils/constants.js";
import { validateAppData } from "../utils/data-validation.js";
import {
    backupSummary,
    buildImport,
    createSampleData,
    parseBackup,
    serializeBackup,
    validateBackupFile
} from "../utils/data-management.js";

// Backup policy and candidate construction. No persistence or UI side effects.
// AppState owns preview identity/revisions; StorageService owns the actual write.
export class DataService {
    async readFile(file) {
        validateBackupFile(file);
        return parseBackup(await file.text());
    }

    export(data) {
        return serializeBackup(data);
    }

    summarize(data) {
        return backupSummary(data);
    }

    prepareImport(current, backup, options = {}) {
        const validated = validateAppData(backup);
        const result = buildImport(current, validated, options);
        const mode = options.mode ?? "merge";
        return {
            ...result,
            mode,
            useImportedSettings: mode === "replace" || options.useImportedSettings === true,
            incoming: Object.freeze(this.summarize(validated))
        };
    }

    prepareSample(current, now = new Date()) {
        const sample = createSampleData(now);
        return {
            data: buildImport(current, sample).data,
            incoming: Object.freeze(this.summarize(sample))
        };
    }

    prepareReset() {
        return createDefaultData();
    }
}
