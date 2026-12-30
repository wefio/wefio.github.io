# wefio 博客维护指南

本指南适用于整个博客仓库。开始前先读 `README.md`，运行 `git status --short`，保留已有的内容和暂存区改动。

## 本地开发

- 首次检出后运行 `git submodule update --init --recursive` 和 `npm ci`。项目通过 npm 提供 Hugo。
- 在仓库根目录运行 `npm run dev`，访问 http://127.0.0.1:1313/ 。如果预览已在运行，直接复用。预览包括草稿和未来文章。
- 使用 `npm run build` 生成正式站点。直接运行 Hugo 会跳过 NMG 索引构建。
- 不要手改或提交生成目录 `.preview/`、`public/`、`resources/_gen/` 和 `node_modules/`。

## 内容与导航

- 保持 Markdown 可在 Obsidian 和 VS Code 中直接编辑。优先使用 Hugo 和主题已有能力，引入自定义语法前先确认标准 Markdown 无法满足需求。
- 公式、Mermaid 和提示块由 `layouts/_markup/` 处理。Mermaid 由 `tools/site.mjs` 从 npm 依赖复制到忽略目录，避免提交生成的库文件。修改渲染时用 `posts/hello-blog/` 的后记检查实际效果、复制源码和折叠行为。
- 新文章用 `npx hugo new content posts/my-note/index.md` 创建。保留默认草稿状态，图片放在文章目录内并使用相对路径。修改旧文章时保持目录名和永久链接稳定。
- 分类和标签取自文章头部的 `categories` 和 `tags`。左侧菜单参照 `content/pages/about.md` 的 `menus.main`，用 `weight` 排序，用 `params.icon` 选择图标。避免在模板中重复维护这些列表。
- `content/projects/` 只展示作者选定的项目和信息。不要自动导入 GitHub 仓库。
- Obsidian 新插入的图片由 `tools/compact-image.mjs` 压缩，保留已有附件和 Markdown 链接。独立图片的 Markdown 标题作为图注。改动图片流程时检查透明度、中文路径、WebP 大图、PNG/JPG 下载和移动端布局。

## 前台与搜索

- Stack 是固定版本的 Git 子模块。优先在 `layouts/` 覆盖模板，样式和交互分别维护在 `static/css/blog.css` 和 `static/js/site.js`。图标沿用 `assets/icons/` 的 Lucide 风格，不用表情符号代替按钮图标。
- 首页保留一个顶部搜索框，左侧为无头像导航，右侧为归档、分类和标签。关于、归档、开源项目和实验室共用导航与标题样式。上下篇和推荐阅读只放在文章末尾。
- 仅在正式站加载 Cloudflare Web Analytics 和 Giscus。评论按路径关联，限 posts 正式文章并尊重 `comments: false`。本地开发不得发送访问统计或创建测试讨论。
- 桌面阅读页以最大宽度 820px 的正文为中心。左右侧栏独立开关，只有打开的侧栏占位，正文和可见侧栏整体居中。保留桌面偏好，手机端使用临时抽屉。没有目录的文章隐藏目录按钮。
- 首页卡片与阅读页之间用 0.25 秒平滑展开或收回，保持背景亮度。正式站遵循系统减弱动效设置，本地可用 `/?motion=0` 检查无动画的跳转。
- 搜索数据从 `layouts/home.json` 输出，经 `tools/index.cjs` 构建为 `nmg/index.bin`，由 `static/nmg/worker.js` 查询。修改索引格式时同步检查构建端和浏览器端。更新 NMG 快照时保留许可并在 README 记录来源版本。

## 验证与交付

- 修改内容、模板或构建逻辑后运行 `npm run build`。确认受影响的页面符合预期，草稿和未来文章未进入正式页面及搜索结果。
- 修改界面时检查桌面和手机宽度、浅色和深色模式。涉及阅读页时试用字号、左右侧栏的四种组合、偏好恢复和手机抽屉。
- 修改搜索时用已知文章的中文关键词验证结果和跳转，再检查编辑、删除后索引是否更新。删除文章或更改永久链接会触发预览服务重启，待服务恢复后再检查旧链接。
- `sample: true` 的示例只供本地预览。正式构建和发布检查通过 `tools/samples.mjs` 排除示例及其文章目录内的附件。避免直接调用 Hugo 发布。修改示例属性或路径后运行 `npm run samples` 刷新 `.git/info/exclude` 的自动管理区块，不要手写示例路径。Git 已跟踪的文件不受忽略规则影响。
- 仓库公开，`draft: true` 仅影响站点构建。推送前检查暂存清单，避免夹带未授权公开的草稿和附件。推送到 `main` 后检查对应提交的 Pages 工作流和线上页面。
