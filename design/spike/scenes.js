// Scene index: one card per scenario, numbers computed from the model (physics.js), never typed.
import { SCENARIOS, ranges, weatherOf, stopping, hardText, VEHICLES } from "../../docs/assets/js/physics.js";

const ORDER = ["highway-rain", "fog", "night-pedestrian", "occluded-child", "snow", "glare", "tunnel", "parking", "deer", "drone-wire", "harbour", "warehouse", "rail"];
const NB = "\u202f", m = (v) => `${v < 10 && v > 0 ? v.toFixed(1) : Math.round(v)}<span class="unit">${NB}m</span>`; // one decimal below 10 m
const grid = document.getElementById("grid");
for (const id of ORDER) {
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) continue;
  const w = weatherOf(s), r = ranges(w, s.target), stop = stopping(s.vehicle, s.speed, w).stop;
  const li = document.createElement("li"); li.className = "card";
  li.innerHTML = `
    <img src="thumbs/${id}.webp" width="640" height="360" alt="" loading="lazy" decoding="async">
    <div class="body">
      <span class="meta">${VEHICLES[s.vehicle].name} · ${s.speed}${NB}km/h</span>
      <h2><a href="stage.html?scene=${id}">${s.title}</a></h2>
      <p>${hardText(s)}</p>
      <div class="facts" role="list">
        <span role="listitem"><span class="k" style="--c:var(--camera)">Camera</span><b>${m(r.camera)}</b></span>
        <span role="listitem"><span class="k" style="--c:var(--lidar)">LiDAR</span><b>${m(r.lidar)}</b></span>
        <span role="listitem"><span class="k" style="--c:var(--radar)">Radar</span><b>${m(r.radar)}</b></span>
        <span role="listitem"><span>To stop</span><b>${m(stop)}</b></span>
      </div>
    </div>`;
  grid.append(li);
}
