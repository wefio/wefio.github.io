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
2. 将 PNG 或 JPG 粘贴或拖入文章，插件会将处理后的文件放到本篇的 `images` 目录，并插入相对链接。图注写在路径后面的双引号里。
3. 点击「预览」打开本机 Hugo 页面。预览服务没运行时插件会尝试启动它。
4. 点击「发布 / 更新」。未配置 origin 时仅做本地演练。也可以随时用命令面板的「wefio 博客：发布演练」或 `npm run check-post -- posts/my-note/index.md`，演练不修改原稿。
5. 正式推送要求本地和 origin 的 main 已初始化并同步，暂存区为空。检查确认框内的文件后再推送。插件会在临时目录按正式文章构建并检查页面和 NMG 索引，成功后才修改 draft、提交并推送。本篇目录内所有改动的 PNG、JPEG、WebP、GIF 和 AVIF 都会一起提交，包括未引用图片。其他类型的附件需要单独处理。请勿在文章目录存放私人文件。

「拉取」仅在工作区干净时快进 main。「历史版本」列出当前文章最近 30 条提交。推送失败时本地提交仍在，先检查 `git status` 和远端记录再重试推送，避免强推。推送到 main 后由 GitHub Actions 自动部署。

`npm test` 使用临时仓库和本地裸仓库验证发布流程，不连接真实远端。

## Markdown 增强

示例见 [《我给 wefio 搭了个博客，第一篇却归了我》的后记](content/posts/hello-blog/index.md#后记我等到了还多了一道算术题)。文章无需额外配置。

- 行内公式用 `$x^2$`，独立公式在上下两行各写 `$$`。Hugo 构建时生成 MathML，浏览器无需加载公式脚本。普通美元符号可写成 `\$`。
- 围栏代码块的语言写 `mermaid` 可绘制流程图等图表。只在包含图表的文章加载本站托管的 Mermaid。图表解析失败时保留源码。
- Obsidian 提示块首行写 `> [!tip] 标题`，内容各行以 `> ` 开头。将 `-` 或 `+` 紧接在右方括号后，可设置默认折叠或展开。
- 高亮代码块可以一键复制。复制功能需要 HTTPS 或 localhost 等安全上下文。

## 交互实验

在 Markdown 正文单独一行插入以下短代码，运行 `npm run dev` 预览。

```text
{{< experiment type="mujoco" name="inverted-pendulum" >}}
```

点「启动实验」才会从本站加载 MuJoCo WebAssembly。点「向右推」，观察小车位置、摆角和控制力。重置保留参数，取消「自动平衡」后可以对照同样推力下的结果。离开可视区域时仿真暂停。

3DGS 目前只保留场景和封面地址，页面显示占位说明，不下载场景。后续在 `static/lab/experiments.js` 注册 `3dgs`，模块导出 `mount(host)`，读取 `host.dataset.src` 和 `host.dataset.poster`，返回资源清理函数。

```text
{{< experiment type="3dgs" src="scene.splat" poster="preview.webp" >}}
```

## 文章配图

图片单独成段，前后各空一行。方括号里写替代文字，双引号里的说明显示在图片下方，也可以省略。

```markdown
![文件夹预览面板](images/example.png.webp "选中一个文件夹，右侧就会显示它占用的空间。")
```

博客库插件在粘贴或拖入静态 PNG、JPEG 时调用 Sharp，按比例限制在 2560 × 8192 以内。PNG 会比较无损和有损 WebP，JPEG 用质量 90 的 WebP。转换后更小时只存一份 WebP，否则保留原文件。文件名末尾的 `.png.webp` 或 `.jpg.webp` 用来记住优先下载格式。请自行保留需要归档的原件。手动复制到目录的图片和已有附件不改写，Hugo 为文章内的本地 PNG、JPEG 生成 WebP 展示图。

点击独立配图可放大，左右切图，按 Esc 退出。最左侧的下载箭头直接保存当前大图（通常是 WebP），不重新编码。旁边的 PNG 和 JPG 按钮在读者浏览器里转换当前大图。透明区域导出 JPG 时会铺白底。转换无法还原压缩丢失的细节。右键另存仍会保存网页使用的格式。外链图片不提供转换下载。

## 构建

`npm run build` 生成 public 站点，排除草稿和未来文章。正式发布时传入实际网址，如 `npm run build -- --baseURL https://wefio.github.io/`。

站点模板覆盖 Stack 布局，复用主题的 Markdown 渲染钩子与图片处理。NMG 词法搜索使用 5f726458 版本的分词与扩展模块快照，分别在 tools/vendor 和 static/nmg 中。构建器从 Hugo 输出的 index.json 生成单文件压缩倒排表。Web Worker 在搜索时按需加载，搜索范围为 posts 正文、标题、摘要、分类及标签。直接运行 Hugo 不会更新搜索索引，请使用 npm 脚本。

图标许可见 static/lucide-license.txt，NMG 许可见 static/nmg/LICENSE.txt。查看器使用本地托管的 PhotoSwipe 5.4.4，许可见 static/photoswipe/LICENSE。



## 评论和访问统计

正式文章末尾的评论使用 Giscus，按文章网址路径关联到 GitHub Discussions 的 Announcements 分类。访客可以阅读，登录 GitHub 后可评论和回应。站长在 GitHub Discussions 管理评论。单篇文章的 YAML 中可以写 `comments: false` 关闭评论。修改已发布文章的路径可能使旧讨论无法匹配。

访问统计在 Cloudflare 控制台的 Web Analytics 中查看，选择 `wefio.github.io`。使用站点公开的 JS 片段标识，配置在 `hugo.toml` 的 `params.analyticsToken`，留空可停用。禁止在这里填写 Cloudflare API 密钥。评论组件和统计脚本只在正式域名构建中启用，本地开发服务器不会加载它们。

打开文章时自动查询 Cloudflare Web Analytics，浏览量显示在标题上方。首页自动显示文章总数，一次请求同时加载站点汇总和各篇文章的浏览量。统计窗口为 UTC 今天及之前六天，缓存五分钟。访问次数不是去重访客数，文章浏览量也不代表读完次数。拦截统计脚本的访问可能不会计入。

统计 Worker 独立部署。进入 `worker/`，首次部署时使用 `wrangler deploy --var ACCOUNT_ID:你的账户ID`，再用 `wrangler secret put ANALYTICS_TOKEN` 设置仅限该账户的 Account Analytics Read 令牌。后续改动用 `wrangler deploy` 更新，保留线上变量。公开接口仅返回站点汇总和已发布文章路径对应的计数。修改接口地址时同步调整 `hugo.toml` 中的 `statsUrl`。本地预览不发起统计查询。

## 链接分享预览

首页使用固定品牌图。文章和独立页面依次选取 YAML 中的 `share_image`、`cover`、正文第一张 Markdown 图片。没有图片时只提供标题和摘要。内置 `cover: waves` 使用蓝色波形图。分享图不会叠加标题，也不改变首页的文章卡片。

指定分享图可写 `share_image: images/share.jpg`，文件放在文章目录中。页面描述优先读取 `description`，缺省时依次取摘要、正文和站点副标题。构建输出 Open Graph、Twitter Card 和文章 BlogPosting JSON-LD，具体排版由接收链接的平台决定。

## 收录和发布检查

首页、正式文章、独立页面和有内容的专题栏目会写入站点地图。分类、标签、重复列表和空栏目保留站内导航，标记为 `noindex,follow`。单页可在 YAML 中设置 `noindex: true`，它仍会公开发布，私密内容请留在本地。Mermaid 在图表距离可视区域 500 像素以内时加载。

正式构建后，Actions 在上传前运行 `python3 tools/check-site.py https://wefio.github.io/`，检查首页标题、规范网址、站内链接和锚点、robots.txt、站点地图、RSS 与搜索索引。脚本只使用 Python 标准库，参数应与构建时的 baseURL 一致。缺少图片替代文字只会提示，装饰图可以保留空描述。

## GitHub Pages

[Publish Hugo blog](https://github.com/wefio/wefio.github.io/actions/workflows/pages.yml) 在 main 推送时运行，也支持手动执行。构建任务安装依赖和主题、运行发布测试、按 Pages 地址生成站点和搜索索引。只有 public 目录会上传给部署任务。部署成功后访问 https://wefio.github.io/ 。

构建失败时，检查对应运行记录中的第一个失败步骤。修复后推送 main 即可重新部署。若需回滚，可在 main 上用 git revert 撤销问题提交后推送。
