import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("blog release in an isolated repository", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "blog release "));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cwd = path.join(root, "work"),
    remote = path.join(root, "origin.git");
  fs.mkdirSync(cwd);
  const exec = (bin, ...args) =>
    execFileSync(bin, args, {
      cwd,
      encoding: "utf8",
      stdio: "pipe",
      windowsHide: true,
    }).trim();
  const git = (...args) => exec("git", ...args);
  for (const file of [
    "hugo.toml",
    "layouts",
    "assets",
    "static",
    "content",
    ".gitignore",
  ])
    fs.cpSync(file, path.join(cwd, file), {
      recursive: true,
      filter: (p) => path.basename(p) !== ".obsidian",
    });
  fs.symlinkSync(path.resolve("themes"), path.join(cwd, "themes"), "junction");
  git("init", "-b", "main");
  git("config", "user.name", "Test");
  git("config", "user.email", "test@example.invalid");
  git("init", "--bare", "-b", "main", remote);
  git(
    "add",
    "content",
    "assets",
    "static",
    "layouts",
    "hugo.toml",
    ".gitignore",
  );
  git("commit", "-m", "initial");
  const file = "posts/test-note/index.md",
    post = "content/" + file,
    local = path.join(cwd, post);
  fs.mkdirSync(path.dirname(local), { recursive: true });
  const draft =
    "---\ntitle: 发布演练\ndate: 2025-04-01\ndraft: true\nsample: false\ntags: [测试]\n---\n\n正文\n";
  fs.writeFileSync(local, draft);
  const run = (...args) =>
    exec(process.execPath, path.resolve("tools/publish.mjs"), file, ...args);
  const push = () => run("--push");
  assert.match(run(), /演练通过/);
  assert.throws(push, /origin/);
  assert.equal(fs.readFileSync(local, "utf8"), draft);
  git("remote", "add", "origin", remote);
  git("push", "origin", "main");
  const sync = () => exec(process.execPath, path.resolve("tools/samples.mjs"));
  const sample = draft
    .replace("sample: false", "sample: true")
    .replace("draft: true", "draft: false");
  const project = "content/projects/sample-regression.md";
  const asset = "content/posts/test-note/hidden.txt";
  fs.writeFileSync(local, sample);
  fs.writeFileSync(path.join(cwd, asset), "private");
  fs.writeFileSync(path.join(cwd, project), sample);
  fs.writeFileSync(path.join(cwd, "content/private.canvas"), "{}");
  fs.appendFileSync(path.join(cwd, ".git/info/exclude"), "\n/manual-rule\n");
  sync();
  assert.equal(
    git("check-ignore", "--", post, asset, project),
    [post, asset, project].join("\n"),
  );
  assert.throws(push, /示例文章/);
  assert.throws(() => run(), /示例文章/);
  exec(process.execPath, path.resolve("tools/site.mjs"), "build");
  for (const output of [
    "posts/test-note/index.html",
    "posts/test-note/hidden.txt",
    "projects/sample-regression/index.html",
    "private.canvas",
  ])
    assert.equal(
      fs.existsSync(path.join(cwd, "public", output)),
      false,
      output,
    );
  assert.doesNotMatch(
    fs.readFileSync(path.join(cwd, "public/index.json"), "utf8"),
    /test-note|sample-regression/,
  );
  fs.writeFileSync(local, draft);
  fs.writeFileSync(
    path.join(cwd, project),
    draft.replace("sample: false\n", ""),
  );
  sync();
  assert.equal(
    git("check-ignore", "--", post, asset, project, "manual-rule"),
    "manual-rule",
  );
  fs.unlinkSync(path.join(cwd, asset));
  fs.unlinkSync(path.join(cwd, project));
  fs.writeFileSync(local, draft.replace("2025", "2099"));
  assert.throws(push, /未来日期/);
  fs.writeFileSync(local, draft);
  fs.appendFileSync(path.join(cwd, "content/_index.md"), "\nprivate change\n");
  git("add", "content/_index.md");
  assert.throws(push, /暂存区/);
  git("restore", "--staged", "content/_index.md");
  fs.writeFileSync(path.join(path.dirname(local), "private.txt"), "private");
  assert.throws(push, /private.txt/);
  fs.unlinkSync(path.join(path.dirname(local), "private.txt"));
  fs.writeFileSync(
    path.join(path.dirname(local), "测试 1.png"),
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  const exclude = path.join(cwd, ".git/info/exclude");
  const original = fs.readFileSync(exclude, "utf8");
  fs.appendFileSync(exclude, "\n/" + post + "\n");
  const state = git("status", "--porcelain", "-uall");
  for (const attempt of [() => run(), push]) {
    assert.throws(attempt, /文章被 Git 忽略[\s\S]*info[\\/]exclude/);
    assert.equal(fs.readFileSync(local, "utf8"), draft);
    assert.equal(git("status", "--porcelain", "-uall"), state);
  }
  fs.writeFileSync(exclude, original);
  assert.match(push(), /已推送/);
  const show = (p) => git("--git-dir=" + remote, "show", "main:" + p);
  assert.match(show(post), /draft: false/);
  assert.doesNotMatch(show("content/_index.md"), /private change/);
  assert.match(
    git("-c", "core.quotepath=false", "ls-tree", "-r", "--name-only", "HEAD"),
    /测试 1.png/,
  );
  fs.appendFileSync(local, "更新正文");
  assert.match(push(), /已推送/);
  assert.match(show(post), /更新正文/);
  assert.match(push(), /最新版本/);
  git("commit", "--allow-empty", "-m", "other");
  git("push", "origin", "main");
  git("update-ref", "refs/heads/main", "HEAD~1");
  assert.throws(push, /不一致/);
});
