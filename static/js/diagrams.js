// Keep the original code readable when a diagram cannot be rendered.
const diagrams = [...document.querySelectorAll(".body .diagram")].map(
  (box) => ({
    box,
    source: box.querySelector("pre"),
  }),
);
let sequence = 0;
async function drawDiagrams() {
  const run = ++sequence;
  const dark = document.body.classList.contains("dark");
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    themeVariables: {
      darkMode: dark,
      primaryColor: dark ? "#1d304d" : "#eff5ff",
      primaryTextColor: dark ? "#ecf1fc" : "#193558",
      primaryBorderColor: dark ? "#618fcf" : "#90afe1",
      lineColor: dark ? "#9fb9df" : "#53749f",
    },
    fontFamily: getComputedStyle(document.body).fontFamily,
    flowchart: {
      htmlLabels: false,
      padding: 10,
      nodeSpacing: 26,
      rankSpacing: 34,
    },
    suppressErrorRendering: true,
  });
  for (const [i, { box, source }] of diagrams.entries()) {
    if (sequence !== run) return;
    try {
      const { svg } = await mermaid.render(
        "diagram-" + run + "-" + i,
        source.textContent,
      );
      if (sequence === run) box.innerHTML = svg;
    } catch {
      if (sequence === run) box.replaceChildren(source);
    }
  }
}
function startDiagrams() {
  drawDiagrams();
  let dark = document.body.classList.contains("dark");
  new MutationObserver(() => {
    if (dark === document.body.classList.contains("dark")) return;
    dark = !dark;
    drawDiagrams();
  }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
}

// Keep the source visible if the library is unavailable.
const mermaidUrl = document.currentScript.dataset.mermaid;
function loadMermaid() {
  const script = document.createElement("script");
  script.src = mermaidUrl;
  script.onload = startDiagrams;
  document.head.append(script);
}
if (diagrams.length) {
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      loadMermaid();
    }, { rootMargin: "500px 0px" });
    diagrams.forEach(({ box }) => observer.observe(box));
  } else {
    loadMermaid();
  }
}
