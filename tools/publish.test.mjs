import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

test("new screenshots retain transparency and small files never grow", async () => {
  const input = await sharp({
    create: {
      width: 640,
      height: 360,
      channels: 4,
      background: { r: 12, g: 65, b: 120, alpha: 0.5 },
    },
  })
    .png()
    .toBuffer();
  const compact = (bytes) =>
    execFileSync(process.execPath, ["tools/compact-image.mjs"], {
      input: bytes,
    });
  const output = compact(input);
  assert.equal((await sharp(output).metadata()).format, "webp");
  assert.ok(output.length < input.length);
  assert.deepEqual(
    await sharp(output).raw().toBuffer(),
    await sharp(input).raw().toBuffer(),
  );
  const tiny = await sharp(input).resize(1, 1).jpeg().toBuffer();
  assert.ok(compact(tiny).length <= tiny.length);
});

test("blog release in an isolated repository", async (t) => {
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
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  const picture = "测试%201.png";
  const optimized = path.join(path.dirname(local), "photo.jpg.webp");
  await sharp(path.join(path.dirname(local), "测试 1.png"))
    .webp()
    .toFile(optimized);
  fs.writeFileSync(
    local,
    draft.replace("draft: true", "draft: false\ncover: photo.jpg.webp") +
      "\n![界面](" +
      picture +
      ' "窗口右侧的预览")\n\n![](photo.jpg.webp)\n\n行内 ![图标](' +
      picture +
      ")\n",
  );
  exec(process.execPath, path.resolve("tools/site.mjs"), "build");
  const page = fs.readFileSync(
    path.join(cwd, "public/posts/test-note/index.html"),
    "utf8",
  );
  assert.doesNotMatch(page, /class=giscus|data-cf-beacon|data-stats=/);
  assert.match(page, /property="?og:description"? content="?正文/);
  const shareUrl = (html) =>
    html.match(/property="?og:image"? content="?([^" >]+)/)?.[1];
  assert.match(shareUrl(page), /photo\.jpg/);
  fs.writeFileSync(
    local,
    fs
      .readFileSync(local, "utf8")
      .replace("cover:", "share_image: 测试 1.png\ncover:"),
  );
  const firstImage = path.join(cwd, "content/posts/first-image");
  fs.mkdirSync(firstImage);
  fs.copyFileSync(optimized, path.join(firstImage, "图 1.webp"));
  fs.writeFileSync(
    path.join(firstImage, "index.md"),
    draft.replace("draft: true", "draft: false") + "\n![截图](图%201.webp)\n",
  );
  const closed = path.join(cwd, "content/posts/no-comments");
  fs.mkdirSync(closed);
  fs.writeFileSync(
    path.join(closed, "index.md"),
    draft.replace("draft: true", "draft: false\ncomments: false") +
      '\n{{< experiment type="mujoco" name="inverted-pendulum" >}}\n' +
      '\n{{< experiment type="3dgs" src="scene.splat" poster="view.webp" >}}\n' +
      "\n行内 $x^2$ 与代码 `$x^2$`\n\n> [!question]- 答案\n> $$\n> \\frac{1}{2}\n> $$\n\n> [!tip]+ 提示\n> 试试\n\n> 普通引用\n\n```mermaid\nflowchart TD\n A --> B\n```\n",
  );
  const token = "0".repeat(32);
  execFileSync(
    process.execPath,
    [
      path.resolve("tools/site.mjs"),
      "build",
      "--baseURL",
      "https://wefio.github.io/",
    ],
    {
      cwd,
      stdio: "pipe",
      windowsHide: true,
      env: {
        ...process.env,
        HUGO_PARAMS_ANALYTICSTOKEN: token,
        HUGO_PARAMS_GISCUS_ENABLED: "true",
      },
    },
  );
  const html = (dir) =>
    fs.readFileSync(path.join(cwd, "public", dir, "index.html"), "utf8");
  assert.match(
    html("posts/test-note"),
    /class=giscus data-repo=wefio\/wefio.github.io/,
  );
  assert.doesNotMatch(html("posts/no-comments"), /comments-title|class=giscus/);
  const custom = shareUrl(html("posts/test-note"));
  assert.match(decodeURIComponent(custom), /测试/);
  assert.match(decodeURIComponent(shareUrl(html("posts/first-image"))), /图/);
  assert.equal(shareUrl(html("posts/no-comments")), undefined);
  assert.doesNotMatch(
    html("posts/no-comments"),
    /twitter:image|summary_large_image|"image":/,
  );
  const rich = html("posts/no-comments");
  assert.doesNotMatch(page, /lab\/experiments\.js/);
  assert.match(rich, /lab\/experiments\.js/);
  assert.match(rich, /data-name="?inverted-pendulum/);
  assert.match(rich, /data-src="?scene\.splat"? data-poster="?view\.webp/);
  assert.ok(fs.existsSync(path.join(cwd, "public/vendor/mujoco/mujoco.wasm")));
  assert.equal(rich.match(/<math\b/g)?.length, 2);
  assert.match(rich, /<mfrac>/);
  assert.doesNotMatch(rich, /<mo>&gt;<\/mo>/);
  assert.match(rich, /<details class="callout callout-question"><summary>答案/);
  assert.match(rich, /<details class="callout callout-tip" open>/);
  assert.match(rich, /<blockquote><p>普通引用/);
  assert.match(rich, /data-mermaid="?\/vendor\/mermaid\/mermaid\.min\.js/);
  assert.doesNotMatch(rich, /<script[^>]*src="?\/vendor\/mermaid\//);
  assert.match(html("."), /<h1\b[^>]*>.*wefio/);
  assert.match(html("pages"), /name=robots content="noindex,follow"/);
  const sitemap = fs.readFileSync(path.join(cwd, "public/sitemap.xml"), "utf8");
  assert.match(sitemap, /\/posts\/test-note\/<\/loc>/);
  assert.doesNotMatch(sitemap, /\/(pages|categories|tags)\//);
  assert.doesNotMatch(page, /mermaid.min.js/);
  assert.ok(
    fs.existsSync(path.join(cwd, "public/vendor/mermaid/mermaid.min.js")),
  );
  assert.doesNotMatch(html("."), /class=giscus/);
  assert.match(
    html("."),
    /data-stats=https:\/\/wefio-blog-stats\.[^ >]+\/stats/,
  );
  assert.match(html("."), /文章总数/);
  assert.match(html("."), /live2d-widgets@1\.0\.1/);
  assert.match(html("."), /src="?\/flight\.js/);
  assert.doesNotMatch(rich, /src="?\/flight\.js/);
  assert.match(html("."), /data-views=\/posts\/test-note\//);
  assert.doesNotMatch(
    html("."),
    /查看统计|hidden data-views|<button[^>]*data-stats/,
  );
  assert.match(html("posts/test-note"), /data-post=\/posts\/test-note\//);
  assert.match(html("posts/test-note"), /fetch\(\w+\.dataset\.stats/);
  assert.match(html("posts/test-note"), /<span class=post-reads/);
  assert.doesNotMatch(html("."), /rel=preload[^>]*as=fetch/);
  for (const dir of [".", "posts/test-note", "posts/no-comments"])
    assert.ok(html(dir).includes(`data-cf-beacon='{"token":"${token}"}'`));
  assert.equal(page.match(/<figure\b/g)?.length, 2);
  assert.equal(page.match(/<figcaption>/g)?.length, 1);
  assert.match(page, /<figcaption>窗口右侧的预览<\/figcaption>/);
  assert.match(page, /<a href=[^>]+\.webp[^>]*aria-label/);
  assert.match(page, /srcset=[^>]*\.webp/);
  assert.match(page, /js\/images\.js/);
  assert.match(page, /data-download=["']?png/);
  assert.match(page, /photo\.jpg\.webp["']? data-download=["']?jpg/);
  assert.deepEqual(
    fs.readFileSync(path.join(cwd, "public/posts/test-note/photo.jpg.webp")),
    fs.readFileSync(optimized),
  );
  assert.equal(
    fs.existsSync(path.join(cwd, "public/posts/test-note/测试 1.png")),
    false,
  );
  fs.writeFileSync(local, draft);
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
