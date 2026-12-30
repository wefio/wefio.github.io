import { createPendulum } from "./pendulum.mjs";

const icon = (d) =>
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
const play = icon("M6 4L20 12 6 20Z");
const pause = icon("M8 5V19M16 5V19");
const frame = icon("M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15");
const template = `
<link rel="stylesheet" href="${new URL("./cart.css", import.meta.url)}">
<section class="lab" aria-label="小车倒立摆实验">
<header><div><small>MUJOCO / 01</small><strong>小车倒立摆</strong></div>
<span class="state" role="status">待启动</span><button id="full" aria-label="全屏" title="全屏">${frame}</button></header>
<canvas class="scene" aria-label="小车在水平轨道上接住摆杆"></canvas>
<div class="values">
<div>摆角<b id="angle">0.0°</b></div><div>小车位置<b id="position">0.00 m</b></div><div>控制力<b id="force">0.0 N</b></div>
</div>
<div class="record">
<div class="legend"><span id="scale">摆角 ±20° · 控制力 ±20 N</span><span>最近 6 秒</span></div>
<canvas class="graph" aria-label="摆角和控制力随时间的变化"></canvas></div>
<div class="controls">
<div class="group"><button class="primary" id="run">${play}启动实验</button>
<button id="reset" disabled>${icon("M3 4V10H9M3 10A9 9 0 1 1 5 18")}重置</button></div>
<div class="group"><button id="left" disabled>${icon("M20 12H4M10 6L4 12 10 18")}向左推</button>
<button id="right" disabled>向右推${icon("M4 12H20M14 6L20 12 14 18")}</button></div>
<label><input type="checkbox" id="balance" checked>自动平衡</label>
</div>
<footer>
<label>推力<input type="range" id="strength" min="0.2" max="3" step="0.1" value="1"><output for="strength">1.0 N</output></label>
<label>纠偏增益<input type="range" id="gain" min="0.35" max="1.6" step="0.05" value="1"><output for="gain">1.00×</output></label>
</footer></section>`;

function context(canvas) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio, 2);
  if (
    canvas.width !== Math.round(w * ratio) ||
    canvas.height !== Math.round(h * ratio)
  ) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return [ctx, w, h];
}
function path(ctx, points, color, width = 1) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function disc(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fill();
}
function scene(canvas, x, angle, time, colors) {
  const [ctx, w, h] = context(canvas);
  if (w <= 36 || h <= 68) return;
  const { ink, rod, line, mut } = colors;
  const unit = Math.min((w - 36) / 3.1, (h - 68) / 0.8);
  const mid = w / 2,
    cx = mid + x * unit,
    y = h - 58,
    top = y - 0.7 * unit;
  const step = unit / 4;
  ctx.globalAlpha = 0.65;
  for (let i = -6; i <= 6; i++)
    path(
      ctx,
      [
        [mid + i * step, 0],
        [mid + i * step, y + 25],
      ],
      line,
    );
  for (let i = y; i > 0; i -= step)
    path(
      ctx,
      [
        [0, i],
        [w, i],
      ],
      line,
    );
  ctx.globalAlpha = 1;
  ctx.font = "12px Consolas, monospace";
  ctx.textAlign = "left";
  ctx.fillStyle = mut;
  ctx.fillText("t = " + time.toFixed(2) + " s", 14, 21);
  const rail = y + 24;
  ctx.lineCap = "round";
  path(
    ctx,
    [
      [mid - unit * 1.52, rail],
      [mid + unit * 1.52, rail],
    ],
    mut,
    2,
  );
  ctx.textAlign = "center";
  for (let i = -6; i <= 6; i++) {
    const px = mid + step * i;
    path(
      ctx,
      [
        [px, rail + 4],
        [px, rail + (i % 4 ? 7 : 10)],
      ],
      mut,
    );
    if (i % 4 === 0)
      ctx.fillText(i === 0 ? "0" : i < 0 ? "−1 m" : "+1 m", px, rail + 24);
  }
  ctx.setLineDash([4, 5]);
  path(
    ctx,
    [
      [cx, top - 12],
      [cx, y],
    ],
    mut,
  );
  ctx.setLineDash([]);
  const bw = Math.max(34, 0.28 * unit);
  for (const sign of [-1, 1]) {
    disc(ctx, cx + sign * bw * 0.31, y + 17, 6.4, ink);
    disc(ctx, cx + sign * bw * 0.31, y + 17, 2.6, mut);
  }
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.roundRect(cx - bw / 2, y - 2, bw, 17, 4);
  ctx.fill();
  const tx = cx + 0.7 * unit * Math.sin(angle),
    ty = y - 0.7 * unit * Math.cos(angle);
  path(
    ctx,
    [
      [cx, y],
      [tx, ty],
    ],
    rod,
    6,
  );
  disc(ctx, tx, ty, 8, rod);
  disc(ctx, cx, y, 8, ink);
  disc(ctx, cx, y, 4, "#ffb34b");
}
function record(canvas, history, now, colors, limit) {
  const [ctx, w, h] = context(canvas);
  for (let i = 0; i <= 6; i++)
    path(
      ctx,
      [
        [(w * i) / 6, 0],
        [(w * i) / 6, h],
      ],
      colors.line,
    );
  for (let i = 0; i <= 4; i++)
    path(
      ctx,
      [
        [0, (h * i) / 4],
        [w, (h * i) / 4],
      ],
      i === 2 ? colors.mut : colors.line,
    );
  for (const [key, color, scale] of [
    ["force", colors.signal, 20],
    ["angle", colors.rod, limit],
  ]) {
    const points = history.map((p) => [
      w * (1 - (now - p.time) / 6),
      h / 2 - (p[key] * (h / 2 - 3)) / scale,
    ]);
    path(ctx, points, color, 2);
  }
}
let runtime;
function engine() {
  return (runtime ??= import("../vendor/mujoco/mujoco.js")
    .then((m) => m.default())
    .catch((e) => {
      runtime = null;
      throw e;
    }));
}

export function mount(host) {
  const root = host.shadowRoot || host.attachShadow({ mode: "open" });
  root.innerHTML = template;
  const $ = (selector) => root.querySelector(selector);
  const run = $("#run"),
    reset = $("#reset"),
    state = $(".state"),
    balance = $("#balance"),
    gain = $("#gain"),
    strength = $("#strength");
  let sim,
    running = false,
    loading = false,
    closed = false,
    visible = false,
    raf = 0,
    last = 0,
    remainder = 0,
    next = 0;
  const samples = [];
  const degrees = (angle) => (angle * 180) / Math.PI;
  let palette;
  function colors() {
    const style = getComputedStyle(host);
    palette = Object.fromEntries(
      ["ink", "mut", "line"].map((k) => [
        k,
        style.getPropertyValue("--" + k).trim(),
      ]),
    );
    palette.rod = getComputedStyle($("#angle")).color;
    palette.signal = getComputedStyle($("#force")).color;
    draw();
  }
  function draw() {
    const angle = sim?.angle || 0,
      x = sim?.x || 0,
      time = sim?.time || 0;
    scene($(".scene"), x, angle, time, palette);
    const limit = Math.max(
      20,
      Math.ceil(Math.max(0, ...samples.map((p) => Math.abs(p.angle))) / 10) *
        10,
    );
    record($(".graph"), samples, time, palette, limit);
    $("#scale").textContent = "摆角 ±" + limit + "° · 控制力 ±20 N";
    const format = (v, n) => (Math.abs(v) < 0.5 * 10 ** -n ? 0 : v).toFixed(n);
    $("#angle").textContent = format(degrees(angle), 1) + "°";
    $("#position").textContent = format(x, 2) + " m";
    $("#force").textContent = format(sim?.force || 0, 1) + " N";
  }
  function schedule() {
    cancelAnimationFrame(raf);
    last = 0;
    if (running && visible && !document.hidden)
      raf = requestAnimationFrame(tick);
  }
  function update() {
    const stopped = sim?.stopped;
    if (stopped) running = false;
    run.disabled = loading || !!stopped;
    reset.disabled = !sim;
    $("#left").disabled = $("#right").disabled = !running;
    run.innerHTML = running
      ? pause + "暂停"
      : play + (sim ? "继续" : "启动实验");
    state.className = "state" + (running ? " live" : stopped ? " stop" : "");
    state.textContent =
      stopped ||
      (loading ? "加载引擎…" : running ? "运行中" : sim ? "已暂停" : "待启动");
    schedule();
    draw();
  }
  function tick(ms) {
    if (last) remainder += Math.min(0.08, (ms - last) / 1000);
    last = ms;
    while (remainder >= sim.dt) {
      sim.step();
      remainder -= sim.dt;
      if (sim.time >= next || sim.stopped) {
        samples.push({
          time: sim.time,
          angle: degrees(sim.angle),
          force: sim.force,
        });
        next += 0.02;
        while (samples[0].time < sim.time - 6) samples.shift();
      }
      if (sim.stopped) {
        update();
        return;
      }
    }
    draw();
    raf = requestAnimationFrame(tick);
  }
  function inputs() {
    if (sim) {
      sim.enabled = balance.checked;
      sim.gain = Number(gain.value);
    }
    gain.disabled = !balance.checked;
    gain.nextElementSibling.value = Number(gain.value).toFixed(2) + "×";
    strength.nextElementSibling.value =
      Number(strength.value).toFixed(1) + " N";
  }
  balance.onchange = gain.oninput = strength.oninput = inputs;
  run.onclick = async () => {
    if (!sim) {
      loading = true;
      update();
      try {
        const mj = await engine();
        if (closed) return;
        sim = createPendulum(mj);
        inputs();
      } catch (e) {
        console.error(e);
        loading = false;
        update();
        state.textContent = "加载失败，请重试";
        return;
      }
      loading = false;
    }
    running = !running;
    update();
  };
  reset.onclick = () => {
    sim.reset();
    samples.length = 0;
    next = remainder = 0;
    running = true;
    update();
  };
  $("#left").onclick = () => sim.nudge(-Number(strength.value));
  $("#right").onclick = () => sim.nudge(Number(strength.value));
  const lab = $(".lab"),
    full = $("#full");
  const dialog = document.createElement("dialog");
  root.append(dialog);
  function setExpanded(expanded) {
    full.title = expanded ? "退出全屏" : "全屏";
    full.setAttribute("aria-label", full.title);
  }
  full.onclick = () => {
    if (dialog.open) return dialog.close();
    host.style.minHeight = host.offsetHeight + "px";
    dialog.append(lab);
    dialog.showModal();
    setExpanded(true);
  };
  dialog.onclose = () => {
    root.append(lab);
    host.style.minHeight = "";
    setExpanded(false);
    full.focus({ preventScroll: true });
  };
  const resize = new ResizeObserver(colors);
  resize.observe(lab);
  const theme = new MutationObserver(colors);
  theme.observe(document.body, {
    attributes: true,
    attributeFilter: ["class"],
  });
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  });
  io.observe(lab);
  document.addEventListener("visibilitychange", schedule);
  $("link").onload = colors;
  colors();
  update();
  return () => {
    closed = true;
    cancelAnimationFrame(raf);
    sim?.dispose();
    io.disconnect();
    theme.disconnect();
    resize.disconnect();
    document.removeEventListener("visibilitychange", schedule);
  };
}
