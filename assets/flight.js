const shell = document.querySelector("#shell");
const targets = new Map();
let total = 0, remaining = 0;
let playing = false;

function finish() {
  hits.disconnect();
  lifecycle.disconnect();
  const points = document.querySelector("#ASTEROIDS-POINTS")?.textContent || "0";
  // Ask the widget to quit on its next frame, including keyboard cleanup.
  for (const player of window.ASTEROIDSPLAYERS ?? []) {
    if (player.keysPressed) player.keysPressed.Escape = true;
  }
  const result = document.createElement("dialog");
  result.id = "flight-result";
  result.setAttribute("aria-labelledby", "flight-title");
  result.innerHTML = `
    <small>wefio<span>.</span>　/　404</small>
    <div class="desk">(╯°□°)╯︵ ┻━┻</div>
    <h2 id="flight-title">你把博客炸没了。</h2>
    <p>清除 <b></b> 个目标，得分 <strong></strong>。<br>还好，我用了 Git。</p>
    <button type="button">撤销上次提交</button>
    <footer>按 Esc 也能恢复页面</footer>`;
  result.querySelector("b").textContent = total;
  result.querySelector("strong").textContent = points;
  const undo = result.querySelector("button");
  const restore = () => {
    if (undo.disabled) return;
    undo.disabled = true;
    result.querySelector(".desk").textContent = "┬─┬ ノ( ' - 'ノ)";
    result.querySelector("h2").textContent = "桌子扶好了。";
    setTimeout(() => location.reload(), 550);
  };
  undo.onclick = restore;
  result.oncancel = (event) => {
    event.preventDefault();
    restore();
  };
  document.body.append(result);
  document.body.classList.add("flight-complete");
  result.showModal();
}

// The widget only shoots DOM leaves. A transparent child gives nested
// controls (including SVG icons) a hit area that follows the layout.
function arm(element, frame) {
  if (!element.offsetWidth || !element.offsetHeight) return;
  const direct = element.matches("img, input");
  const target = direct ? element : document.createElement("span");
  if (!direct) {
    if (getComputedStyle(element).position === "static")
      element.style.position = "relative";
    target.setAttribute("aria-hidden", "true");
    element.append(target);
  }
  target.classList.add("flight-target");
  targets.set(target, { element, frame });
}

// Dates and footer credits share their parent with independent targets.
function wrapText(parent) {
  for (const node of [...parent.childNodes]) {
    if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
    const part = document.createElement("span");
    node.replaceWith(part);
    part.textContent = node.textContent;
    part.className = "flight-text";
  }
}

function start() {
  document.activeElement?.blur();
  // The stats response replaces the view count text, so target its wrapper.
  for (const icon of shell.querySelectorAll(".searchform > svg, [data-views]")) {
    const part = document.createElement("span");
    part.className = icon.matches("svg") ? "flight-icon" : "flight-views";
    icon.replaceWith(part);
    part.append(icon);
  }
  shell.querySelectorAll(".meta, main > footer").forEach(wrapText);
  for (const element of shell.querySelectorAll(
    "#site-nav :is(.brand, .sub, nav a, button), #widgets :is(h3, .widgetbox, .chip)",
  )) arm(element);

  for (const box of shell.querySelectorAll(
    "main > :is(.story, .featured, .single, footer), .searchform",
  )) {
    const frame = { box, left: 0 };
    const before = targets.size;
    for (const part of box.querySelectorAll(
      ".art, img.cover, .meta b, .flight-text, .flight-views, h2, p, .flight-icon, input, kbd, footer a",
    )) arm(part, frame);
    frame.left = targets.size - before;
    if (frame.left) total++;
    else arm(box);
  }
  total += targets.size;
  remaining = total;
  hits.observe(shell, { childList: true, subtree: true });
  progress();
}

function progress() {
  const score = document.querySelector("#ASTEROIDS-NAVIGATION");
  if (score) score.dataset.progress = `剩余 ${remaining} / ${total} 个目标　·　按住 B 提示`;
}

const hits = new MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.removedNodes) {
      const hit = targets.get(node);
      if (!hit) continue;
      targets.delete(node);
      remaining--;
      const { element, frame } = hit;
      if (frame) {
        element.style.visibility = "hidden";
        if (element.matches(".meta b") && element.nextElementSibling?.matches("i"))
          element.nextElementSibling.style.visibility = "hidden";
        if (--frame.left === 0) {
          frame.box.classList.add("flight-frame");
          arm(frame.box);
        }
      } else {
        element.remove();
      }
    }
  }
  progress();
  if (!remaining) finish();
});

const lifecycle = new MutationObserver(() => {
  const active = document.body.classList.contains("ASTEROIDSYEAH");
  if (active === playing) return;
  playing = active;
  if (active) start();
  else {
    hits.disconnect();
    location.reload();
  }
});
lifecycle.observe(document.body, { attributes: true, attributeFilter: ["class"] });
