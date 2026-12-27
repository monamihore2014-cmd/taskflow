import { API_CONFIG } from "../utils/constants.js";

export class ApiError extends Error {
    constructor(code, message, cause) {
        super(message, { cause });
        this.name = "ApiError";
        this.code = code;
    }
}

// Only this layer calls fetch. One timeout covers both headers and JSON decoding.
export class ApiService {
    constructor({
        fetcher = (...args) => globalThis.fetch(...args),
        timeoutMs = API_CONFIG.timeoutMs
    } = {}) {
        this.fetcher = fetcher;
        this.timeoutMs = timeoutMs;
    }

    async get(url) {
        const controller = new AbortController();
        let timer;
        const timeout = new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(new ApiError("TIMEOUT", "The request timed out."));
                controller.abort();
            }, this.timeoutMs);
        });
        const request = async () => {
            let response;
            try {
                response = await this.fetcher(url, {
                    signal: controller.signal,
                    headers: { Accept: "application/json" },
                    credentials: "omit",
                    cache: "no-store"
                });
            } catch (error) {
                throw new ApiError("NETWORK", "Could not connect to the service.", error);
            }
            if (!response.ok)
                throw new ApiError(
                    "HTTP",
                    "The service returned an error (" + response.status + ")."
                );
            try {
                return await response.json();
            } catch (error) {
                throw new ApiError(
                    "INVALID_RESPONSE",
                    "The service returned unreadable data.",
                    error
                );
            }
        };
        try {
            return await Promise.race([request(), timeout]);
        } finally {
            clearTimeout(timer);
        }
    }
}
