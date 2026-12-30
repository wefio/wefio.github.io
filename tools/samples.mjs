import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

// A leaf bundle owns all its resources. A standalone page owns only its file.
export function samples(root = ".") {
  const paths = [];
  function visit(relative) {
    const dir = path.join(root, relative);
    if (!fs.existsSync(dir)) return;
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (item.name.startsWith(".")) continue;
      const file = relative + "/" + item.name;
      if (item.isDirectory()) {
        visit(file);
        continue;
      }
      if (!item.isFile() || !/\.md$/i.test(item.name)) continue;
      const yaml = fs
        .readFileSync(path.join(root, file), "utf8")
        .match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/)?.[1];
      if (!yaml) continue;
      const doc = parseDocument(yaml);
      if (doc.errors.length)
        throw Error(file + " 的 YAML 有误，已保留原忽略规则");
      if (doc.has("sample") && typeof doc.get("sample") !== "boolean")
        throw Error(file + " 的 sample 需要填写 true 或 false");
      if (doc.get("sample") === true)
        paths.push(
          item.name === "index.md" && relative !== "content"
            ? relative + "/"
            : file,
        );
    }
  }
  visit("content");
  return paths.sort();
}

export function syncSamples(paths = samples()) {
  const exclude = execFileSync(
    "git",
    ["rev-parse", "--git-path", "info/exclude"],
    { encoding: "utf8", windowsHide: true },
  ).trim();
  const original = fs.existsSync(exclude)
    ? fs.readFileSync(exclude, "utf8")
    : "";
  const start = "# BEGIN wefio sample",
    end = "# END wefio sample";
  const section =
    /^# BEGIN wefio sample\r?\n[\s\S]*?^# END wefio sample(?:\r?\n|$)/m;
  if (original.includes(start) && !section.test(original))
    throw Error("Git 示例规则区块不完整，请检查 " + exclude);
  const rules = paths.map((p) => "/" + p.replace(/[*?[\]\\]/g, "\\$&"));
  const block = rules.length ? [start, ...rules, end, ""].join("\n") : "";
  const next = section.test(original)
    ? original.replace(section, () => block)
    : original +
      (block && original && !original.endsWith("\n") ? "\n" : "") +
      block;
  if (next !== original) {
    fs.mkdirSync(path.dirname(exclude), { recursive: true });
    fs.writeFileSync(exclude, next);
  }
}

// Filter before Hugo discovers pages, taxonomies, feeds and bundle resources.
export function withPublicContent(root, build) {
  const excluded = new Set(samples(root).map((p) => path.resolve(root, p)));
  if (!excluded.size) return build([]);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "wefio-content-"));
  try {
    fs.cpSync(path.resolve(root, "content"), temp, {
      recursive: true,
      filter: (p) =>
        !excluded.has(path.resolve(p)) &&
        !path.basename(p).startsWith(".") &&
        !fs.lstatSync(p).isSymbolicLink(),
    });
    return build(["--contentDir", temp]);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    syncSamples();
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
