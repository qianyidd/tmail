import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import PostalMime from "postal-mime";

const target = process.argv[2] || "test/eml";
const abs = resolve(target);
const files = statSync(abs).isDirectory()
  ? readdirSync(abs)
      .filter((f) => f.endsWith(".eml"))
      .sort()
      .map((f) => join(abs, f))
  : [abs];

for (const file of files) {
  const buf = readFileSync(file);
  const mail = await PostalMime.parse(buf, { attachmentEncoding: "arraybuffer" });
  console.log("===", file, "===");
  console.log("From:", mail.from?.name ? `${mail.from.name} <${mail.from.address}>` : mail.from?.address);
  console.log("Subject:", mail.subject);
  console.log("Text:", (mail.text || "").trim().slice(0, 140));
  console.log("Has HTML:", !!mail.html, "HTML length:", mail.html?.length || 0);
  console.log(
    "Attachments:",
    (mail.attachments || []).map((a) => `${a.filename || "(unnamed)"} (${a.content?.byteLength ?? 0} B)`),
  );
}
