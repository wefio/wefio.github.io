import fs from "node:fs";
const base = "content/.obsidian",
  dest = base + "/plugins/wefio-blog";
fs.mkdirSync(dest, { recursive: true });
for (const name of ["main.js", "manifest.json"])
  fs.copyFileSync("tools/obsidian/" + name, dest + "/" + name);
const config = base + "/app.json";
if (!fs.existsSync(config))
  fs.writeFileSync(
    config,
    JSON.stringify(
      {
        useMarkdownLinks: true,
        newLinkFormat: "relative",
        attachmentFolderPath: "./images",
      },
      null,
      2,
    ),
  );
console.log(
  "插件已安装到 content。请在 Obsidian 打开 content 文件夹，在第三方插件中启用 wefio 博客。",
);
