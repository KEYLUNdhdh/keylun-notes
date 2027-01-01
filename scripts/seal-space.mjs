// Input: a machine-generated 32-byte key (base64url) on stdin, and a local JSON file.
// The resulting binding contains a verifier and ciphertext, never the key or page text.
import { createHash, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const [source, destination] = process.argv.slice(2);
if (!source || !destination || process.stdin.isTTY) {
    throw new Error("Provide the private key via stdin and pass input and output filenames.");
}
let input = "";
for await (const chunk of process.stdin) input += chunk;
const password = input.trim();
const raw = Buffer.from(password, "base64url");
if (raw.length !== 32 || raw.toString("base64url") !== password) throw new Error("Invalid key");

const content = JSON.parse(await readFile(source, "utf8"));
if (!content.title || !content.year || !content.items?.length ||
    content.items.some(item => !item.label || !item.text)) throw new Error("Invalid private content");

const hash = value => createHash("sha256").update(value).digest("base64");
const verifier = hash(hash(password));
const iv = randomBytes(12);
const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, Buffer.from(JSON.stringify(content)));
const payload = Buffer.concat([iv, Buffer.from(encrypted)]).toString("base64");
await writeFile(destination, JSON.stringify({ verifier, payload }), { mode: 0o600, flag: "wx" });
