const {
  Plugin,
  Modal,
  Notice,
  Setting,
  MarkdownView,
  requestUrl,
} = require("obsidian");
const { execFile, spawn } = require("child_process");
const { promisify } = require("util");
const path = require("path");

class Dialog extends Modal {
  onClose() {
    this.contentEl.empty();
  }
}
module.exports = class Blog extends Plugin {
  onload() {
    this.root = path.dirname(this.app.vault.adapter.getBasePath());
    const refresh = (file) => {
      if (file && file.extension !== "md" && !file.children) return;
      clearTimeout(this.sampleTimer);
      this.sampleTimer = setTimeout(() => {
        this.exec("node", "tools/samples.mjs").catch(
          (e) => new Notice(e.stderr || e.message),
        );
      }, 800);
    };
    this.app.workspace.onLayoutReady(() => {
      for (const event of ["create", "modify", "rename", "delete"])
        this.registerEvent(this.app.vault.on(event, refresh));
      refresh();
    });
    this.register(() => clearTimeout(this.sampleTimer));
    for (const name of ["editor-paste", "editor-drop"]) {
      this.registerEvent(
        this.app.workspace.on(name, (event, editor, view) => {
          const transfer = event.clipboardData || event.dataTransfer;
          const note = view.file;
          if (
            event.defaultPrevented ||
            !/^posts\/[^/]+\/index\.md$/.test(note?.path) ||
            !transfer?.files.length ||
            transfer.getData("text/plain")
          )
            return;
          const files = Array.from(transfer.files);
          if (!files.every((f) => /^(image\/jpeg|image\/png)$/.test(f.type)))
            return;
          let pos = editor.getCursor();
          if (event.type === "drop") {
            const point = { x: event.clientX, y: event.clientY };
            const offset = editor.cm?.posAtCoords?.(point);
            pos =
              offset == null
                ? editor.posAtCoords?.(point)
                : editor.offsetToPos(offset);
          }
          if (!pos) return;
          event.preventDefault();
          this.insertImages(files, editor, view, note, pos).catch(
            (e) => new Notice(e.message),
          );
        }),
      );
    }
    this.busy = false;
    for (const [id, icon, name, handler] of [
      ["new", "file-plus", "新建文章", this.create],
      ["preview", "eye", "预览", this.preview],
      ["publish", "cloud-upload", "发布 / 更新", this.publish],
      ["pull", "cloud-download", "拉取", this.pull],
      ["history", "history", "历史版本", this.history],
      ["check", null, "发布演练", this.check],
    ]) {
      const callback = () => this.run(handler);
      if (icon) this.addRibbonIcon(icon, "博客 · " + name, callback);
      this.addCommand({ id, name, callback });
    }
  }
  async insertImages(files, editor, view, note, pos) {
    const vault = this.app.vault;
    const dir = note.parent.path + "/images";
    if (!(await vault.adapter.exists(dir))) await vault.createFolder(dir);
    const links = [];
    for (const file of files) {
      const input = Buffer.from(await file.arrayBuffer());
      const data = await new Promise((resolve) => {
        const child = execFile(
          "node",
          ["tools/compact-image.mjs"],
          {
            cwd: this.root,
            windowsHide: true,
            encoding: "buffer",
            maxBuffer: input.length + 1024,
          },
          (error, output) => {
            if (error || !output.length) {
              new Notice("压缩失败，已保留原图");
              resolve(input);
            } else resolve(output);
          },
        );
        child.stdin.on("error", () => {}); // Process failure is handled above.
        child.stdin.end(input);
      });
      const ext = {
        "image/jpeg": "jpg",
        "image/png": "png",
      }[file.type];
      const webp = data.toString("ascii", 8, 12) === "WEBP";
      const name = crypto.randomUUID() + "." + ext + (webp ? ".webp" : "");
      await vault.createBinary(
        dir + "/" + name,
        data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      );
      links.push("![](images/" + name + ")");
    }
    if (view.file !== note)
      throw Error("图片已保存到 " + dir + "，文章已切换，请手动插入");
    editor.replaceRange(links.join("\n\n"), pos);
  }
  async run(handler) {
    if (this.busy) return new Notice("正在处理上一个操作");
    this.busy = true;
    try {
      const workspace = this.app.workspace;
      const file = workspace.getActiveFile();
      const view =
        workspace.getActiveViewOfType(MarkdownView) ??
        workspace
          .getLeavesOfType("markdown")
          .find((leaf) => leaf.view.file === file)?.view;
      if (view && view.file === file) await view.save();
      await handler.call(this, file?.path);
    } catch (e) {
      new Notice((e.stderr || e.message).trim().slice(0, 650), 10000);
    } finally {
      this.busy = false;
    }
  }
  async exec(cmd, ...args) {
    const { stdout } = await promisify(execFile)(cmd, args, {
      cwd: this.root,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
    });
    return stdout.trim();
  }
  post(file) {
    if (!/^posts\/[\p{L}\p{N}_-]+\/index\.md$/u.test(file))
      throw Error("请先打开 posts 下的文章 index.md");
    return file.split("/")[1];
  }
  create() {
    const dialog = new Dialog(this.app),
      el = dialog.contentEl;
    dialog.setTitle("新建博客文章");
    let title = "",
      slug = "";
    new Setting(el)
      .setName("标题")
      .addText((t) => t.onChange((v) => (title = v.trim())));
    new Setting(el)
      .setName("网址目录")
      .setDesc("留空则自动生成，发布后保持不变")
      .addText((t) =>
        t.setPlaceholder("my-note").onChange((v) => (slug = v.trim())),
      );
    new Setting(el).addButton((b) =>
      b
        .setButtonText("创建草稿")
        .setCta()
        .onClick(async () => {
          if (!title || (slug && !/^[a-z0-9][a-z0-9_-]*$/.test(slug)))
            return new Notice(
              "请填写标题，目录仅支持小写英文、数字、短横线和下划线",
            );
          b.setDisabled(true);
          try {
            const now = new Date(),
              date = new Date(+now - now.getTimezoneOffset() * 60000)
                .toISOString()
                .slice(0, 10);
            const dir =
              "posts/" + (slug || date + "-" + Date.now().toString(36));
            const vault = this.app.vault;
            if (await vault.adapter.exists(dir))
              throw Error("目录已存在，请换一个网址目录");
            await vault.createFolder(dir);
            const file = await vault.create(
              dir + "/index.md",
              "---\ntitle: " +
                JSON.stringify(title) +
                "\ndate: " +
                date +
                '\ndraft: true\ndescription: ""\ncategories: []\ntags: []\n---\n\n',
            );
            dialog.close();
            await this.app.workspace.getLeaf(false).openFile(file);
          } catch (e) {
            new Notice(e.message);
            b.setDisabled(false);
          }
        }),
    );
    dialog.open();
  }
  async preview(file) {
    const slug = this.post(file),
      url = "http://127.0.0.1:1313/posts/" + encodeURIComponent(slug) + "/";
    for (let i = 0; i < 40; i++) {
      try {
        if ((await requestUrl({ url, throw: false })).status === 200) {
          window.open(url);
          return;
        }
      } catch {
        if (!i && !this.server) {
          const child = spawn("node", ["tools/site.mjs", "dev"], {
            cwd: this.root,
            windowsHide: true,
            stdio: "ignore",
          });
          this.server = child;
          child.on("error", (e) => new Notice(e.message));
          child.on("close", () => (this.server = null));
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw Error("预览未就绪，请在博客根目录运行 npm run dev 查看错误");
  }
  onunload() {
    this.server?.kill();
  }
  async check(file) {
    this.post(file);
    new Notice("正在演练 Hugo 构建和搜索索引…");
    new Notice(await this.exec("node", "tools/publish.mjs", file), 7000);
  }
  async publish(file) {
    const slug = this.post(file);
    await this.exec("node", "tools/samples.mjs");
    if (this.app.metadataCache.getCache(file)?.frontmatter?.sample === true)
      throw Error(
        "这是示例文章。替换内容后请将 sample 改为 false 或移除此属性。",
      );
    const remotes = await this.exec("git", "remote");
    if (!remotes.split(/\s+/).includes("origin")) {
      new Notice("未配置 origin，本次仅在本地演练");
      return this.check(file);
    }
    const dialog = new Dialog(this.app);
    dialog.setTitle("发布 / 更新 · " + slug);
    dialog.contentEl.createEl("p", {
      text: "将设为正式文章并把本篇及目录内改动的图片提交到 origin/main。请确认目录内没有私人图片。",
    });
    const changes = await this.exec(
      "git",
      "-c",
      "core.quotepath=false",
      "status",
      "--short",
      "-uall",
      "--",
      "content/posts/" + slug,
    );
    dialog.contentEl.createEl("pre", { text: changes || "没有文件改动" });
    new Setting(dialog.contentEl)
      .addButton((b) => b.setButtonText("取消").onClick(() => dialog.close()))
      .addButton((b) =>
        b
          .setButtonText("确认推送")
          .setCta()
          .onClick(() => {
            dialog.close();
            this.run(async function () {
              new Notice("正在检查并发布…");
              new Notice(
                await this.exec("node", "tools/publish.mjs", file, "--push"),
                8000,
              );
            });
          }),
      );
    dialog.open();
  }
  async pull() {
    await this.exec("node", "tools/samples.mjs");
    if (await this.exec("git", "status", "--porcelain"))
      throw Error("本地有未提交的修改，请先处理后再拉取");
    if ((await this.exec("git", "branch", "--show-current")) !== "main")
      throw Error("请先切换到 main");
    new Notice(await this.exec("git", "pull", "--ff-only", "origin", "main"));
  }
  async history(file) {
    this.post(file);
    if (!(await this.exec("git", "branch", "--list")))
      throw Error("仓库还没有首次提交，暂无历史版本");
    const text = await this.exec(
      "git",
      "log",
      "--follow",
      "-30",
      "--format=%h  %as  %s",
      "--",
      "content/" + file,
    );
    const dialog = new Dialog(this.app);
    dialog.setTitle("历史版本");
    dialog.contentEl.createEl("pre", {
      text: text || "这篇文章还没有提交记录",
    });
    dialog.open();
  }
};
