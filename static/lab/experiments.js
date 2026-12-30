const renderers = {
  "mujoco/inverted-pendulum": () => import("./cart-view.js"),
  // A future 3DGS adapter can use host.dataset.src and host.dataset.poster.
};
class BlogExperiment extends HTMLElement {
  async connectedCallback() {
    const { type, name } = this.dataset;
    const renderer = renderers[name ? type + "/" + name : type];
    if (!renderer) return;
    const version = (this.version = Symbol());
    try {
      const { mount } = await renderer();
      if (this.version === version) this.cleanup = mount(this);
    } catch {
      this.textContent = "实验界面加载失败，请刷新重试。";
    }
  }
  disconnectedCallback() {
    this.version = null;
    this.cleanup?.();
    this.cleanup = null;
  }
}
customElements.define("blog-experiment", BlogExperiment);
