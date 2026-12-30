const links = [...document.querySelectorAll(".body .post-image > a")];
let busy = false;
for (const link of links) {
  link.addEventListener("click", async (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    if (busy) return;
    busy = true;
    try {
      const { default: PhotoSwipe } = await import(
        "../photoswipe/photoswipe.esm.min.js"
      );
      const slides = links
        .map((element) => {
          const img = element.querySelector("img");
          return {
            element,
            src: element.href,
            download: element.dataset.download,
            width: Number(img.getAttribute("width")) || img.naturalWidth,
            height: Number(img.getAttribute("height")) || img.naturalHeight,
            alt: img.alt,
            caption: element.nextElementSibling?.textContent || "",
          };
        })
        .filter((slide) => slide.width && slide.height);
      const index = slides.findIndex((slide) => slide.element === link);
      if (index < 0) throw Error("图片尚未加载");
      const viewer = new PhotoSwipe({
        dataSource: slides,
        index,
        bgOpacity: 0.92,
        paddingFn: (_, item) => ({
          top: 44,
          bottom: item.caption ? 76 : 16,
          left: 0,
          right: 0,
        }),
        closeTitle: "关闭大图",
        zoomTitle: "缩放",
        arrowPrevTitle: "上一张",
        arrowNextTitle: "下一张",
        errorMsg: "图片加载失败",
      });
      viewer.on("uiRegister", () => {
        viewer.ui.registerElement({
          name: "download",
          order: 8,
          isButton: false,
          html: '<a download></a><button type="button" title="下载 PNG">PNG</button><button type="button" title="下载 JPG">JPG</button>',
          onInit(el) {
            const original = el.querySelector("a");
            const [png, jpg] = el.querySelectorAll("button");
            for (const button of [png, jpg]) {
              button.onclick = async () => {
                button.disabled = true;
                try {
                  await downloadImage(viewer.currSlide.data, button === jpg);
                } catch {
                  button.textContent = "失败";
                  setTimeout(() => {
                    button.textContent = button === jpg ? "JPG" : "PNG";
                  }, 1800);
                } finally {
                  button.disabled = false;
                }
              };
            }
            viewer.on("change", () => {
              const { src, download: format } = viewer.currSlide.data;
              el.hidden = !format;
              if (!format) return;
              original.href = src;
              original.title = /\.webp$/i.test(original.pathname)
                ? "下载 WebP 原图"
                : "下载原图";
              original.setAttribute("aria-label", original.title);
              jpg.style.order = format === "jpg" ? "-1" : "0";
            });
          },
        });
        viewer.ui.registerElement({
          name: "caption",
          appendTo: "root",
          isButton: false,
          onInit(el) {
            viewer.on("change", () => {
              el.textContent = viewer.currSlide.data.caption;
            });
          },
        });
      });
      viewer.on("destroy", () => {
        busy = false;
      });
      viewer.init();
    } catch {
      busy = false;
      location.assign(link.href);
    }
  });
}

async function downloadImage(slide, jpeg) {
  const image = new Image();
  image.src = slide.src;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (jpeg) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(image, 0, 0);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, jpeg ? "image/jpeg" : "image/png", 0.94),
  );
  if (!blob) throw Error("图片转换失败");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download =
    (slide.alt || document.querySelector("article h1")?.textContent || "image")
      .replace(/[\\/:*?"<>|]/g, "-")
      .slice(0, 80) + (jpeg ? ".jpg" : ".png");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
