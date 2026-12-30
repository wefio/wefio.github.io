# wefio 博客

本地开发使用 Node.js、npm 与 Git。Hugo 由项目依赖提供，Stack 4.0.4 通过 Git 子模块固定版本。

```powershell
git submodule update --init --recursive
npm ci
npm run dev
```

本机已装好依赖，日常只需在此目录运行 `npm run dev`。浏览器打开 http://localhost:1313/ 。预览包含草稿及未来日期的文章。保存 Markdown 后 Hugo 会刷新页面并重建静态搜索索引。删除文章或变更文章永久链接时预览服务会自动重启，以清除旧页面。

## 内容

- 可将 content 作为 Obsidian 仓库。图片使用标准 Markdown 相对路径，例如 `![图片说明](images/example.webp)`。
- 每篇文章保存为 `content/posts/文章目录/index.md`。用稳定的目录名保持链接不变。首页读取 title、date、description、categories、tags、pinned 和 cover。封面可填同目录图片的相对路径，waves 为内置波形封面。
- 新文章可用 `npx hugo new content posts/my-note/index.md` 创建。默认草稿。正式构建前改为 `draft: false`。
- 左侧菜单参照 `content/pages/about.md` 中的 menus.main。weight 控制排序，params.icon 对应 assets/icons 中的 Lucide 图标。
- `content/projects/` 每个 Markdown 文件代表手选的项目，实验室入口为 `content/lab/_index.md`。
- 文末优先读取 related_posts 中的页面路径，再根据标签和分类匹配，跳过当前及相邻文章。
- 文章和项目在 YAML 属性中设置 `sample: true` 后，仅供本地预览，正式构建会排除它们。示例文章目录内的图片也会一起排除。要沿用示例，请替换内容，然后取消勾选 `sample` 或删除该属性。普通 `tags` 不影响发布。
- Obsidian 博客插件会自动同步本地 Git 忽略规则。用其他编辑器修改示例属性或路径后，运行 `npm run samples`。Git 已跟踪的文件仍会显示改动。`draft: true` 控制草稿状态，无法保护公开仓库里的私人内容。

## Obsidian 发布

桌面版在项目根目录运行 `npm run obsidian`，将 `content` 文件夹作为单独的库打开，在第三方插件里启用「wefio 博客」。只在信任该仓库时启用，插件会在本机运行 Node 和 Git。源码位于 `tools/obsidian/`，更新后重新运行安装命令并重载插件。安装器只在库没有 app.json 时初始化相对路径、标准 Markdown 链接和附件目录 `./images`。

1. 点击「新建文章」，输入标题，可填固定的英文网址目录。编辑旧文直接打开对应目录下的 `index.md`，改标题无需改目录。
2. 插入图片时使用文章目录下的相对路径。贴图后检查图片是否位于本篇的 images 目录。Hugo 负责生成响应式图片，Git 中保留原图。
3. 点击「预览」打开本机 Hugo 页面。预览服务没运行时插件会尝试启动它。
4. 点击「发布 / 更新」。未配置 origin 时仅做本地演练。也可以随时用命令面板的「wefio 博客：发布演练」或 `npm run check-post -- posts/my-note/index.md`，演练不修改原稿。
5. 正式推送要求本地和 origin 的 main 已初始化并同步，暂存区为空。检查确认框内的文件后再推送。插件会在临时目录按正式文章构建并检查页面和 NMG 索引，成功后才修改 draft、提交并推送。本篇目录内所有改动的 PNG、JPEG、WebP、GIF 和 AVIF 都会一起提交，包括未引用图片。其他类型的附件需要单独处理。请勿在文章目录存放私人文件。

「拉取」仅在工作区干净时快进 main。「历史版本」列出当前文章最近 30 条提交。推送失败时本地提交仍在，先检查 `git status` 和远端记录再重试推送，避免强推。推送到 main 后由 GitHub Actions 自动部署。

`npm test` 使用临时仓库和本地裸仓库验证发布流程，不连接真实远端。

## 构建

`npm run build` 生成 public 站点，排除草稿和未来文章。正式发布时传入实际网址，如 `npm run build -- --baseURL https://wefio.github.io/`。

站点模板覆盖 Stack 布局，复用主题的 Markdown 渲染钩子与图片处理。NMG 词法搜索使用 5f726458 版本的分词与扩展模块快照，分别在 tools/vendor 和 static/nmg 中。构建器从 Hugo 输出的 index.json 生成单文件压缩倒排表。Web Worker 在搜索时按需加载，搜索范围为 posts 正文、标题、摘要、分类及标签。直接运行 Hugo 不会更新搜索索引，请使用 npm 脚本。

图标许可见 static/lucide-license.txt，NMG 许可见 static/nmg/LICENSE.txt。



## GitHub Pages

[Publish Hugo blog](https://github.com/wefio/wefio.github.io/actions/workflows/pages.yml) 在 main 推送时运行，也支持手动执行。构建任务安装依赖和主题、运行发布测试、按 Pages 地址生成站点和搜索索引。只有 public 目录会上传给部署任务。部署成功后访问 https://wefio.github.io/ 。

构建失败时，检查对应运行记录中的第一个失败步骤。修复后推送 main 即可重新部署。若需回滚，可在 main 上用 git revert 撤销问题提交后推送。
