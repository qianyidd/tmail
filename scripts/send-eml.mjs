import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Sends a local .eml file into `wrangler dev`'s built-in email handler endpoint.
// Usage: node scripts/send-eml.mjs <eml-file> <to-address> [from-address] [base-url]
const [, , emlPath, to, from = "sender@example.org", baseUrl = "http://127.0.0.1:8787"] = process.argv;

if (!emlPath || !to) {
  console.error("Usage: node scripts/send-eml.mjs <eml-file> <to-address> [from-address] [base-url]");
  process.exit(1);
}

const raw = readFileSync(resolve(emlPath));
const url = `${baseUrl.replace(/\/$/, "")}/cdn-cgi/handler/email?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
const res = await fetch(url, {
  method: "POST",
  headers: { "content-type": "message/rfc822" },
  body: raw,
});

console.log(`POST ${url} -> ${res.status}`);
const text = await res.text();
if (text) console.log(text);
if (!res.ok) process.exit(1);
