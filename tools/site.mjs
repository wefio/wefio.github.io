import hugo from "hugo-bin";
import { spawn, spawnSync } from "node:child_process";
import {
  watchFile,
  unwatchFile,
  mkdirSync,
  readFileSync,
  copyFileSync,
} from "node:fs";
import index from "./index.cjs";
import { withPublicContent } from "./samples.mjs";
const dev = process.argv[2] === "dev";
const args = process.argv.slice(3);
// Ship the pinned browser build locally, including offline previews.
mkdirSync("static/vendor/mermaid", { recursive: true });
for (const file of ["dist/mermaid.min.js", "LICENSE"]) {
  copyFileSync(
    new URL("../node_modules/mermaid/" + file, import.meta.url),
    "static/vendor/mermaid/" + file.split("/").at(-1),
  );
}
mkdirSync("static/vendor/mujoco", { recursive: true });
for (const name of ["mujoco.js", "mujoco.wasm"]) {
  copyFileSync(
    new URL("../node_modules/@mujoco/mujoco/" + name, import.meta.url),
    "static/vendor/mujoco/" + name,
  );
}
if (!dev) {
  const result = withPublicContent(".", (extra) =>
    spawnSync(hugo, ["--cleanDestinationDir", "--minify", ...args, ...extra], {
      stdio: "inherit",
    }),
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
  index("public");
} else {
  const dir = ".preview";
  mkdirSync(dir, { recursive: true });
  const file = dir + "/index.json";
  let child,
    timer,
    restarting = false,
    stopping = false,
    previous = [];
  function serve() {
    child = spawn(
      hugo,
      [
        "server",
        "--bind",
        "127.0.0.1",
        "--port",
        "1313",
        "--destination",
        dir,
        "--disableFastRender",
        "--cleanDestinationDir",
        "--noHTTPCache",
        "--buildDrafts",
        "--buildFuture",
        ...args,
      ],
      { stdio: "inherit" },
    );
    child.on("exit", (code) => {
      clearTimeout(timer);
      if (restarting && !stopping) {
        restarting = false;
        previous = [];
        serve();
        return;
      }
      unwatchFile(file);
      process.exitCode = code ?? 0;
    });
  }
  watchFile(file, { interval: 180 }, (stat) => {
    if (!stat.size || restarting || stopping) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        const current = new Set(
          JSON.parse(readFileSync(file, "utf8")).map((d) => d.permalink),
        );
        // Hugo's disk server leaves removed permalinks behind until a clean start.
        if (previous.some((link) => !current.has(link))) {
          restarting = true;
          child.kill();
          return;
        }
        previous = [...current];
        index(dir);
      } catch (e) {
        console.error(e);
      }
    }, 60);
  });
  serve();
  function stop() {
    stopping = true;
    child.kill();
  }
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
