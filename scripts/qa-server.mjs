// A non-watching loopback server for deterministic QA. Generated reports never
// trigger a page reload, and project metadata and QA artifacts are not served.
import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".ico": "image/x-icon",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".jpg": "image/jpeg",
    ".webp": "image/webp"
};

export async function startQaServer(override = process.env.TASKFLOW_QA_URL) {
    if (override) {
        const url = new URL(override);
        if (
            !["http:", "https:"].includes(url.protocol) ||
            !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
        )
            throw new Error("TASKFLOW_QA_URL must point to a local, non-reloading server.");
        if (!url.pathname.endsWith("/")) url.pathname += "/";
        return { base: url.href, close: async () => {} };
    }
    const canonicalRoot = await realpath(root);
    const server = createServer(async (request, response) => {
        try {
            const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
            const name = path === "/" ? "index.html" : path.slice(1);
            if (
                !["GET", "HEAD"].includes(request.method) ||
                !/^(?:(?:index|tasks|upcoming|settings)\.html|favicon\.ico|(?:css|js|vendor|assets)\/.+)$/.test(
                    name
                ) ||
                name.split(/[\\/]/).some((part) => part.startsWith(".")) ||
                !types[extname(name)]
            )
                throw new Error("Not found");
            const file = await realpath(resolve(canonicalRoot, name));
            if (!file.startsWith(canonicalRoot + sep)) throw new Error("Not found");
            const bytes = await readFile(file);
            response.writeHead(200, {
                "Content-Type": types[extname(name)],
                "X-Content-Type-Options": "nosniff",
                "Content-Length": bytes.length
            });
            response.end(request.method === "HEAD" ? undefined : bytes);
        } catch {
            response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
            response.end("Not found");
        }
    });
    await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
    });
    return {
        base: "http://127.0.0.1:" + server.address().port + "/",
        close: () =>
            new Promise((resolve, reject) =>
                server.close((error) => (error ? reject(error) : resolve()))
            )
    };
}
