"use strict";
const stats = document.querySelector("[data-stats]");
if (stats) {
  const label = stats.querySelector("span");
  const panel = document.querySelector("#site-counts");
  const cards = document.querySelectorAll("[data-views]");
  const number = (n) => {
    if (!Number.isFinite(n) || n < 0) throw Error("Missing count");
    return n.toLocaleString("zh-CN");
  };
  const reads = (pages, path) =>
    "近 7 天 " + number(pages[decodeURI(path)]) + " 次浏览";
  const loadStats = async () => {
    if (panel && !panel.hidden) {
      panel.hidden = true;
      stats.setAttribute("aria-expanded", "false");
      for (const card of cards) card.hidden = true;
      label.textContent = "查看统计";
      return;
    }
    if (panel) {
      stats.disabled = true;
      label.textContent = "查询中…";
    }
    try {
      const response = await fetch(stats.dataset.stats, {
        signal: AbortSignal.timeout(10000),
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) throw Error("Stats unavailable");
      const { pages, views, visits, start, end } = await response.json();
      stats.title = start + " 至 " + end + "（UTC） · Cloudflare Web Analytics";
      if (panel) {
        document.querySelector("#visits").textContent = number(visits);
        document.querySelector("#views").textContent = number(views);
        for (const card of cards) {
          if (!Object.hasOwn(pages, decodeURI(card.dataset.views))) continue;
          card.textContent = reads(pages, card.dataset.views);
          card.hidden = false;
        }
        panel.hidden = false;
        stats.setAttribute("aria-expanded", "true");
        label.textContent = "收起";
      } else {
        label.textContent = reads(pages, stats.dataset.post);
      }
    } catch {
      label.textContent = panel ? "统计暂不可用，重试" : "浏览量暂不可用";
    } finally {
      if (panel) stats.disabled = false;
    }
  };
  if (panel) stats.onclick = loadStats;
  else loadStats();
}
const codeTools = document.querySelector("#code-tools");
if (codeTools && navigator.clipboard) {
  for (const pre of document.querySelectorAll(".body .highlight > pre")) {
    const code = pre.querySelector("code");
    if (!code) continue;
    const bar = codeTools.content.firstElementChild.cloneNode(true);
    bar.firstElementChild.textContent = code.dataset.lang || "text";
    const label = bar.querySelector("button span");
    let reset;
    bar.querySelector("button").onclick = async () => {
      try {
        await navigator.clipboard.writeText(code.textContent);
        label.textContent = "已复制";
      } catch {
        label.textContent = "请手动复制";
      }
      clearTimeout(reset);
      reset = setTimeout(() => (label.textContent = "复制"), 1800);
    };
    pre.before(bar);
  }
}
const $ = (s) => document.querySelector(s);
const on = (s, f) => {
  const el = $(s);
  if (el) el.onclick = f;
};
const header = $("#shell>header"),
  nav = $("header nav");
const phone = matchMedia("(max-width: 740px)");
const wide = matchMedia("(min-width: 971px)");
const panels = [
  { key: "left", name: "导航", button: $("#side"), panel: header },
  {
    key: "right",
    name: "文章目录",
    button: $("#toc-toggle"),
    panel: $("#post-toc"),
  },
].filter((item) => item.button && item.panel);
const prefs = document.documentElement.dataset;
let drawer;
function renderPanels() {
  for (const item of panels) {
    const setting = prefs[item.key];
    const open = phone.matches
      ? drawer === item
      : setting === "open" ||
        (!setting && item.key === "right" && wide.matches);
    item.panel.classList.toggle("drawer", phone.matches && open);
    item.panel.inert = !open;
    item.button.setAttribute("aria-expanded", String(open));
    item.button.title = (open ? "收起" : "展开") + item.name;
    item.button.setAttribute("aria-label", item.button.title);
  }
  if (!panels.length) return;
  $("article").inert = !!drawer;
  document.body.classList.toggle("drawer-open", !!drawer);
}
function closeNav() {
  nav.classList.remove("open");
  if (!drawer) return;
  const previous = drawer;
  drawer = null;
  renderPanels();
  previous.button.focus({ preventScroll: true });
}
for (const item of panels) {
  item.button.onclick = () => {
    if (phone.matches) {
      drawer = item;
      renderPanels();
      item.panel.querySelector("button").focus({ preventScroll: true });
    } else {
      document.documentElement.classList.add("panels-ready");
      const state = item.panel.inert ? "open" : "closed";
      prefs[item.key] = state;
      try {
        localStorage.setItem("reader." + item.key, state);
      } catch {}
      renderPanels();
    }
  };
}
function syncPanels() {
  drawer = null;
  renderPanels();
}
phone.addEventListener("change", syncPanels);
wide.addEventListener("change", syncPanels);
renderPanels();
on("#toc-close", closeNav);
on("#post-toc", (event) => {
  if (event.target.closest("a")) closeNav();
});
on("#mobile", () => nav.classList.toggle("open"));
on("#drawerClose", closeNav);
on("#veil", closeNav);
function themeLabel() {
  $("#theme span").textContent = document.body.classList.contains("dark")
    ? "浅色模式"
    : "深色模式";
}
themeLabel();
on("#theme", () => {
  const dark = document.body.classList.toggle("dark");
  localStorage.setItem("theme", dark ? "dark" : "light");
  themeLabel();
});
on("#switch", () => $("#theme").click());
const comments = $(".giscus");
if (comments) {
  const theme = () =>
    document.body.classList.contains("dark") ? "dark" : "light";
  const client = document.createElement("script");
  client.src = "https://giscus.app/client.js";
  client.async = true;
  client.crossOrigin = "anonymous";
  Object.assign(client.dataset, comments.dataset, {
    mapping: "pathname",
    strict: "1",
    reactionsEnabled: "1",
    inputPosition: "top",
    lang: "zh-CN",
    loading: "lazy",
    theme: theme(),
  });
  comments.append(client);
  new MutationObserver(() => {
    client.dataset.theme = theme();
    comments
      .querySelector("iframe")
      ?.contentWindow.postMessage(
        { giscus: { setConfig: { theme: theme() } } },
        "https://giscus.app",
      );
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
}
function setSize(size) {
  size = Math.min(24, Math.max(15, size));
  document.body.style.setProperty("--size", size + "px");
  localStorage.setItem("size", size);
}
if (localStorage.size) setSize(Number(localStorage.size));
for (const [id, delta] of [
  ["#less", -1],
  ["#more", 1],
])
  on(id, () =>
    setSize(parseFloat(getComputedStyle($(".body")).fontSize) + delta),
  );
const links = Array.from(document.querySelectorAll("#TableOfContents a"));
function progress() {
  if (!$(".read")) return;
  const height = document.documentElement.scrollHeight - innerHeight;
  $("#progress").style.width =
    (height > 0 ? (scrollY / height) * 100 : 0) + "%";
  let idx = 0;
  links.forEach((link, i) => {
    const h = document.getElementById(decodeURIComponent(link.hash.slice(1)));
    if (h && h.getBoundingClientRect().top <= 135) idx = i;
  });
  links.forEach((link, i) => link.classList.toggle("current", i === idx));
}
addEventListener("scroll", progress, { passive: true });
addEventListener("resize", progress);
if (panels.length) new ResizeObserver(progress).observe($("article"));
progress();
const dialog = $("dialog"),
  field = $("#keyword") || $("dialog input"),
  results = $(".hits") || $(".results");
let worker,
  seq = 0,
  delay;
function search() {
  const id = ++seq,
    query = field.value.trim();
  results.hidden = false;
  results.textContent = "搜索中…";
  clearTimeout(delay);
  delay = setTimeout(() => {
    if (!worker) {
      worker = new Worker(document.body.dataset.worker);
      worker.onerror = () => {
        results.textContent = "索引加载失败，请刷新后再试。";
        worker.terminate();
        worker = null;
      };
      worker.onmessage = ({ data }) => {
        if (seq !== data.id) return;
        results.replaceChildren();
        if (data.error) {
          results.textContent = "索引还未就绪，请稍后重试。";
          return;
        }
        if (!data.hits.length) results.textContent = "没有找到相关文章";
        for (const hit of data.hits) {
          const a = document.createElement("a");
          a.href = hit.url;
          a.textContent = hit.title;
          results.append(a);
        }
      };
    }
    worker.postMessage({ query, id });
  }, 80);
}
function openSearch() {
  closeNav();
  if (dialog && !dialog.open) dialog.showModal();
  field.focus();
}
on("#find", openSearch);
on("#closebtn", () => dialog.close());
field.addEventListener("input", search);
field.addEventListener("focus", search);
field.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.isComposing && !results.hidden)
    results.querySelector("a")?.click();
});
document.addEventListener("keydown", (e) => {
  if (document.querySelector(".pswp")) return;
  if (e.key === "Escape") {
    closeNav();
    results.hidden = true;
    field.blur();
  }
  if (
    e.key === "/" &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !e.target.closest("input,textarea,[contenteditable]")
  ) {
    e.preventDefault();
    openSearch();
  }
});
document.addEventListener("pointerdown", (e) => {
  if (!dialog && !e.target.closest("#searchbar")) results.hidden = true;
});
document.querySelectorAll(".art canvas").forEach(draw);
function draw(canvas) {
  const c = canvas.getContext("2d");
  c.scale(2, 2);
  let bg = c.createLinearGradient(0, 30, 650, 400);
  bg.addColorStop(0, "#081630");
  bg.addColorStop(0.6, "#0a307c");
  bg.addColorStop(1, "#186aff");
  c.fillStyle = bg;
  c.fillRect(0, 0, 680, 400);
  let s = 987;
  function rnd() {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  }
  for (let i = 0; i < 2800; i++) {
    c.fillStyle = "rgba(173,218,255," + rnd() * 0.62 + ")";
    c.fillRect(rnd() * 680, rnd() * 400, rnd() * 1.6, 1);
  }
  function y(x, v) {
    return (
      166 +
      v * 204 +
      61 * Math.sin(0.0105 * x - 3 * v + 0.3) -
      108 * Math.exp(-Math.pow((x - 426 + 156 * v) / 128, 2)) +
      19 * Math.sin(x * 0.017 + v * 4)
    );
  }
  for (let k = 0; k < 101; k++) {
    let v = k / 100;
    c.beginPath();
    for (let x = -5; x <= 690; x += 2) c.lineTo(x, y(x, v));
    c.strokeStyle =
      "rgba(91,192,255," + (0.19 + 0.5 * Math.pow(Math.cos(5 * v), 8)) + ")";
    c.lineWidth = 0.6;
    c.stroke();
    c.lineTo(690, 410);
    c.lineTo(-5, 410);
    c.fillStyle = "rgba(1,14,55,.028)";
    c.fill();
    for (let x = -3; x < 690; x += 6) {
      let a = rnd();
      c.fillStyle = "rgba(176,237,255," + (0.15 + a * 0.8) + ")";
      let w = 0.55 + 1.15 * a;
      c.fillRect(x, y(x, v), w, w);
    }
  }
  const pts = [
    [64, 0.19],
    [164, 0.54],
    [252, 0.26],
    [361, 0.43],
    [456, 0.12],
    [498, 0.66],
    [598, 0.26],
    [660, 0.45],
  ].map(([x, v]) => [x, y(x, v)]);
  for (let i = 0; i < pts.length; i++) {
    let [x, h] = pts[i];
    for (let [a, b] of pts.slice(i + 1, i + 3)) {
      c.beginPath();
      c.moveTo(x, h);
      c.lineTo(a, b);
      c.strokeStyle = "#ceeaff80";
      c.lineWidth = 0.9;
      c.stroke();
    }
    let g = c.createRadialGradient(x, h, 0, x, h, 23);
    g.addColorStop(0, "#a9fdff");
    g.addColorStop(0.27, "#3cbbff99");
    g.addColorStop(1, "#0055ff00");
    c.fillStyle = g;
    c.fillRect(x - 23, h - 23, 46, 46);
    c.beginPath();
    c.arc(x, h, 3.4, 0, 7);
    c.fillStyle = "white";
    c.fill();
  }
}
