// The cart slides on X. Positive hinge rotation about Y leans the rod right.
const xml = `<mujoco model="cartpole">
  <option timestep="0.002" integrator="RK4"/>
  <worldbody>
    <body name="cart">
      <joint name="track" type="slide" axis="1 0 0" damping="0.1"/>
      <geom type="box" size=".14 .08 .055" mass="1" contype="0" conaffinity="0"/>
      <body name="pole" pos="0 0 .055">
        <joint name="pivot" type="hinge" axis="0 1 0" damping=".004"/>
        <geom type="capsule" fromto="0 0 0 0 0 .7" size=".014" mass=".2"/>
      </body>
    </body>
  </worldbody>
  <actuator>
    <motor joint="track" ctrllimited="true" ctrlrange="-20 20"/>
  </actuator>
</mujoco>`;

export function createPendulum(mj) {
  const model = mj.MjModel.from_xml_string(xml);
  const data = new mj.MjData(model);
  const dt = model.opt.timestep;
  let push = 0,
    until = 0;
  const sim = {
    dt,
    enabled: true,
    gain: 1,
    get time() {
      return data.time;
    },
    get x() {
      return data.qpos[0];
    },
    get angle() {
      return data.qpos[1];
    },
    get force() {
      return data.ctrl[0];
    },
    get stopped() {
      if (Math.abs(this.angle) >= Math.PI / 2) return "摆杆已倒下";
      if (Math.abs(this.x) >= 1.35) return "小车到达轨道边界";
      return "";
    },
    reset() {
      mj.mj_resetData(model, data);
      until = push = 0;
      mj.mj_forward(model, data);
    },
    nudge(newtons) {
      push = newtons;
      until = this.time + 0.08;
    },
    step() {
      const [x, theta] = data.qpos;
      const [v, omega] = data.qvel;
      const feedback = 6 * x + 7 * v + this.gain * (48 * theta + 10 * omega);
      data.ctrl[0] = this.enabled ? Math.max(-20, Math.min(20, feedback)) : 0;
      // Horizontal force at the pole tip, projected onto both joint axes.
      const f = this.time < until ? push : 0;
      data.qfrc_applied[0] = f;
      data.qfrc_applied[1] = f * 0.7 * Math.cos(theta);
      mj.mj_step(model, data);
    },
    dispose() {
      data.delete();
      model.delete();
    },
  };
  sim.reset();
  return sim;
}
