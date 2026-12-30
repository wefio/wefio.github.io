import test from "node:test";
import assert from "node:assert/strict";
import init from "@mujoco/mujoco";
import { createPendulum } from "../static/lab/pendulum.mjs";

test("MuJoCo cart recovers from a tap only with feedback", async (t) => {
  const sim = createPendulum(await init());
  t.after(() => sim.dispose());
  assert.equal(sim.dt, 0.002);
  for (const sign of [-1, 1]) {
    sim.reset();
    sim.nudge(sign);
    let peak = 0;
    for (let i = 0; i < 3000; i++) {
      sim.step();
      if (i === 10) assert.ok(sign * sim.angle > 0);
      peak = Math.max(peak, Math.abs(sim.angle));
      assert.equal(sim.stopped, "");
      assert.ok(Math.abs(sim.force) <= 20);
    }
    assert.ok(peak > 0.18 && peak < 0.2);
    assert.ok(Math.abs(sim.angle) < 0.001 && Math.abs(sim.x) < 0.001);
  }
  sim.enabled = false;
  sim.reset();
  sim.nudge(1);
  while (!sim.stopped && sim.time < 2) {
    sim.step();
    assert.equal(sim.force, 0);
  }
  assert.equal(sim.stopped, "摆杆已倒下");
  sim.reset();
  assert.deepEqual([sim.angle, sim.x, sim.time, sim.stopped], [0, 0, 0, ""]);
  sim.enabled = true;
  sim.nudge(3);
  while (!sim.stopped && sim.time < 3) sim.step();
  assert.equal(sim.stopped, "小车到达轨道边界");
});
