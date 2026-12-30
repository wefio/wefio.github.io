import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import hugo from "hugo-bin";
import { parseDocument } from "yaml";
import index from "./index.cjs";
import { syncSamples, withPublicContent } from "./samples.mjs";

const fail = (message) => {
  throw new Error(message);
};
function article(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(\r?\n|$)/);
  if (!match) fail("请为文章添加 YAML 属性");
  const doc = parseDocument(match[1]);
  if (doc.errors.length) fail(doc.errors[0].message);
  if (!String(doc.get("title") ?? "").trim() || !doc.get("date"))
    fail("请填写标题和日期");
  if (doc.get("sample"))
    fail(
      "这是示例文章。替换内容后请将 sample 改为 false 或移除此属性，再发布。",
    );
  if (doc.has("draft") && typeof doc.get("draft") !== "boolean")
    fail("draft 需要填写 true 或 false");
  if (!doc.get("draft")) return source;
  doc.set("draft", false);
  const nl = match[2] || "\n";
  return (
    "---" +
    nl +
    doc.toString({ lineWidth: 0 }).replace(/\n/g, nl) +
    "---" +
    nl +
    source.slice(match[0].length)
  );
}

function verify(work, slug, body) {
  const post = "content/posts/" + slug + "/index.md";
  fs.writeFileSync(path.join(work, post), body);
  withPublicContent(work, (extra) =>
    execFileSync(
      hugo,
      [
        "--source",
        work,
        "--themesDir",
        path.resolve("themes"),
        "--minify",
        ...extra,
      ],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    ),
  );
  const out = path.join(work, "public");
  const link = "/posts/" + slug + "/";
  if (
    !fs.existsSync(path.join(out, link, "index.html")) ||
    !JSON.parse(fs.readFileSync(path.join(out, "index.json"), "utf8")).some(
      (d) => decodeURI(d.permalink) === link,
    )
  )
    fail("未生成预期的文章或搜索条目，请检查未来日期、slug 和 url");
  index(out);
}
export function publish(file, send = false) {
  if (!/^posts\/[\p{L}\p{N}_-]+\/index\.md$/u.test(file))
    fail("请选择 posts/文章目录/index.md");
  const slug = file.split("/")[1],
    post = "content/" + file,
    dir = path.posix.dirname(post);
  const git = (...args) =>
    execFileSync("git", args, {
      encoding: "utf8",
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    }).trim();
  if (fs.realpathSync(post) !== path.resolve(post))
    fail("不支持链接到其他位置的文章");
  syncSamples();
  const before = fs.readFileSync(post, "utf8"),
    body = article(before);
  // Detect ignored drafts before changing draft status or marking images for Git.
  if (
    git("ls-files", "--others", "--ignored", "--exclude-standard", "--", post)
  ) {
    const rule = git(
      "-c",
      "core.quotepath=false",
      "check-ignore",
      "-v",
      "--",
      post,
    );
    fail(
      "文章被 Git 忽略，无法发布。请检查匹配的规则或换用新文章目录。\n" + rule,
    );
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wefio-blog-"));
  try {
    if (!send) {
      for (const name of [
        "hugo.toml",
        "layouts",
        "assets",
        "static",
        "content",
        "config",
        "i18n",
        "data",
      ]) {
        if (fs.existsSync(name))
          fs.cpSync(name, path.join(tmp, name), {
            recursive: true,
            filter: (p) =>
              ![".obsidian", ".trash"].includes(path.basename(p)) &&
              !fs.lstatSync(p).isSymbolicLink(),
          });
      }
      verify(tmp, slug, body);
      return "发布演练通过，原文未改动，未提交或推送";
    }
    if (!git("remote").split(/\s+/).includes("origin"))
      fail("尚未配置 origin，请先使用发布演练");
    if (git("branch", "--show-current") !== "main") fail("只允许从 main 发布");
    const head = git("rev-parse", "HEAD");
    git("fetch", "--no-tags", "origin", "refs/heads/main");
    if (git("rev-parse", "FETCH_HEAD") !== head)
      fail("本地与远程 main 不一致，请先检查拉取或未推送的提交");
    if (git("diff", "--cached", "--name-only"))
      fail("暂存区已有改动，请先处理");
    const paths = () =>
      git(
        "-c",
        "core.quotepath=false",
        "ls-files",
        "-z",
        "--modified",
        "--others",
        "--exclude-standard",
        "--",
        dir,
      )
        .split("\0")
        .filter(Boolean);
    const files = [...new Set([post, ...paths()])];
    for (const p of files) {
      if (
        p !== post &&
        !/^(\S.*\/)?[^/]+\.(png|jpe?g|webp|gif|avif)$/i.test(
          p.slice(dir.length + 1),
        )
      )
        fail("文章目录含其他改动，请先单独处理 " + p);
      if (fs.existsSync(p) && fs.realpathSync(p) !== path.resolve(p))
        fail("不支持链接附件 " + p);
    }
    // Build exactly the tracked site plus this bundle, never another working draft.
    git(
      "checkout-index",
      "--all",
      "--prefix=" + tmp.replaceAll("\\", "/") + "/",
    );
    for (const p of files) {
      const dest = path.join(tmp, p);
      if (fs.existsSync(p)) {
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.copyFileSync(p, dest);
      } else fs.rmSync(dest, { force: true });
    }
    verify(tmp, slug, body);
    if (
      git("rev-parse", "HEAD") !== head ||
      git("branch", "--show-current") !== "main" ||
      fs.readFileSync(post, "utf8") !== before
    )
      fail("检查期间文章或分支有变化，请重试");
    for (const p of files.slice(1)) {
      const dest = path.join(tmp, p);
      if (
        fs.existsSync(p) !== fs.existsSync(dest) ||
        (fs.existsSync(p) && !fs.readFileSync(p).equals(fs.readFileSync(dest)))
      )
        fail("检查期间附件有变化，请重试");
    }
    if (before === body && !paths().length) return "文章已是最新版本";
    if (before !== body) fs.writeFileSync(post, body);
    try {
      git("add", "-N", "--", ...files.filter((p) => fs.existsSync(p)));
      git("commit", "--only", "-m", "blog: " + slug, "--", ...files);
    } catch (e) {
      if (
        before !== body &&
        fs.readFileSync(post, "utf8") === body &&
        git("rev-parse", "HEAD") === head
      )
        fs.writeFileSync(post, before);
      throw e;
    }
    try {
      git("push", "origin", "HEAD:refs/heads/main");
    } catch {
      fail(
        "文章已在本地提交，推送失败。请检查 git status 和远端后重试 git push origin main",
      );
    }
    return "已推送当前文章到 origin/main，部署状态请在 GitHub 查看";
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    console.log(publish(process.argv[2], process.argv[3] === "--push"));
  } catch (e) {
    console.error(e.stderr?.toString().trim() || e.message);
    process.exitCode = 1;
  }
}
