// Scenario timeline: when each sensor detects the hazard, when the brakes engage, and whether the
// vehicle stops or hits it. Pure functions of the scenario and parameters (deterministic, no state),
// built on the first-order model in docs/assets/js/physics.js. Distances are from the ego front
// bumper to the hazard's rear (the point of contact). Motion is closed-form, so any time t
// can be evaluated exactly (scrubbing is O(1)). Units: metres, seconds, m/s.
import { ranges, stopping, weatherOf, VEHICLES } from "../../js/physics.js";

export const SENSORS = ["camera", "lidar", "radar"];

/**
 * @param {object} s scenario from SCENARIOS
 * @param {object} opt { hazard: m (distance to the hazard at t = 0), brakeSensor: "radar"|"lidar"|"camera",
 *                       over: weather overrides, speed: km/h (default: the scenario's), tail: s after the outcome }
 */
export function planScenario(s, opt = {}) {
  const hazard = opt.hazard ?? 180, brakeSensor = opt.brakeSensor ?? "radar", tail = opt.tail ?? 1;
  const speed = opt.speed ?? s.speed;
  const w = weatherOf(s, opt.over), r = ranges(w, s.target), st = stopping(s.vehicle, speed, w);
  const v = speed / 3.6, a = st.a, lat = st.latency;

  // cruise until braking; braking sensor detection always happens while cruising
  const tCruise = (R) => (R <= 0 ? null : Math.max(0, (hazard - R) / v));
  const tDecide = tCruise(r[brakeSensor]);
  const tBrake = tDecide === null ? Infinity : tDecide + lat;
  const tStopRel = v / a; // braking duration
  const xBrake = Number.isFinite(tBrake) ? v * tBrake : Infinity;
  const xStop = xBrake + (v * v) / (2 * a);

  const xFree = (t) => {
    if (t <= tBrake) return v * t;
    const tau = Math.min(t - tBrake, tStopRel);
    return xBrake + v * tau - 0.5 * a * tau * tau;
  };
  const speedFree = (t) => (t <= tBrake ? v : Math.max(0, v - a * (t - tBrake)));
  // first time the vehicle reaches position p (null if it never does)
  const timeAt = (p) => {
    if (p <= 0) return 0;
    if (p <= xBrake) return p / v;
    if (p > xStop + 1e-9) return null;
    const d = p - xBrake, disc = v * v - 2 * a * d; // v·τ − a·τ²/2 = d
    return tBrake + (v - Math.sqrt(Math.max(0, disc))) / a;
  };

  const impact = xStop >= hazard;
  const tEnd = impact ? timeAt(hazard) : tBrake + tStopRel;
  // after an impact the vehicle stays at the contact point (collision dynamics are not modelled)
  const x = (t) => (impact && t >= tEnd ? hazard : xFree(t));
  const speedAt = (t) => (impact && t >= tEnd ? 0 : speedFree(t));
  const events = [];
  for (const k of SENSORS) {
    if (r[k] <= 0) continue;
    const t = timeAt(hazard - r[k]);
    if (t !== null && t <= tEnd) events.push({ t, id: `${k}-detect`, sensor: k, gap: hazard - x(t), label: `${cap(k)} detects the ${noun(s)} at ${fmt(hazard - x(t))} m` });
  }
  if (tDecide !== null) {
    events.push({ t: tDecide, id: "decision", sensor: brakeSensor, label: `${cap(brakeSensor)} triggers braking` });
    events.push({ t: tBrake, id: "brakes-on", label: `Brakes on after ${lat} s` });
  }
  if (impact) {
    const vImp = speedFree(tEnd) * 3.6;
    events.push({ t: tEnd, id: "impact", speedKmh: vImp, label: `Impact at ${fmt(vImp)} km/h` });
  } else {
    events.push({ t: tEnd, id: "stopped", gap: hazard - xStop, label: `Stopped ${fmt(hazard - xStop)} m before the ${noun(s)}` });
  }
  events.sort((p, q) => p.t - q.t);
  return {
    scenario: s.id, hazard, brakeSensor, speed: v, decel: a, latency: lat, ranges: r, stopDistance: st.stop,
    impact, duration: tEnd + tail, events, x, speedAt, timeAt, vehicle: VEHICLES[s.vehicle].name,
  };
}

const cap = (k) => (k === "lidar" ? "LiDAR" : k[0].toUpperCase() + k.slice(1));
const noun = (s) => ({ car: "car ahead", stalled: "stalled car", bike: "bike", wire: "power line", worker: "worker" }[s.target] || s.target);
const fmt = (n) => String(Math.round(n));
