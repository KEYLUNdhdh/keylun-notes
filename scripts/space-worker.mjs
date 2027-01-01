import { createRequire } from "node:module";
import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

// Use the same esbuild and Workers runtime versions pinned by this project's Wrangler.
export const fromWrangler = createRequire(createRequire(import.meta.url).resolve("wrangler"));
export const runtime = "2026-06-25";
export async function bundle(entry = "workers/github-space.js") {
    const result = await fromWrangler("esbuild").build({
        entryPoints: [entry], format: "esm", bundle: true, write: false,
        external: ["cloudflare:workers"],
        loader: { ".html": "text", ".svg": "text", ".css": "text", ".client.js": "text" },
        charset: "utf8",
    });
    return result.outputFiles[0].text;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await mkdir(".private", { recursive: true });
    await writeFile(".private/worker.mjs", await bundle());
}
