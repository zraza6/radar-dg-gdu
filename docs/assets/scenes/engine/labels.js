// HTML labels for a scene: projected each frame, kept off the hazard itself, stacked above their
// anchor while there is room, then beside it, downwards only as a last resort; a leader line runs
// from the nearest point of the label to the anchor. Shared by the scene page and the film.
import * as THREE from "three";

export const LABEL_COLOR = { camera: "#E9D27C", lidar: "#FF8A66", radar: "#56C2FF" };

/**
 * @param host   element holding the labels (positioned), @param svg leader-line <svg>
 * @param opts   { top: px kept free at the top (buttons), className }
 * @returns draw(labels, camera, w, h)
 */
export function labelLayer(host, svg, { top: topFree = 0, className = "lbl" } = {}) {
  const els = new Map();
  return function draw(labels, camera, w, h) {
    const seen = new Set(), placed = [], lines = [];
    const all = [...labels].sort((a, b) => (b.id === "hazard") - (a.id === "hazard"));
    const hz = all.find((l) => l.id === "hazard");
    if (hz) {
      const a = hz.pos.clone().project(camera), g0 = new THREE.Vector3(hz.pos.x, 0, hz.pos.z).project(camera);
      if (a.z < 1 && g0.z < 1) {
        const ax = ((a.x + 1) / 2) * w, ay = ((1 - a.y) / 2) * h, gy = ((1 - g0.y) / 2) * h, hh = Math.max(8, gy - ay), ww = Math.max(24, 1.6 * hh);
        placed.push({ x: ax - ww / 2, y: ay, w: ww, h: hh });
      }
    }
    for (const l of all) {
      let el = els.get(l.id);
      if (!el) { el = document.createElement("div"); el.className = className; if (l.sensor) el.style.color = LABEL_COLOR[l.sensor]; host.append(el); els.set(l.id, el); }
      const p = l.pos.clone().project(camera), on = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05;
      el.style.display = on ? "block" : "none"; seen.add(l.id); if (!on) continue;
      el.textContent = l.text;
      const x = Math.round(((p.x + 1) / 2) * w), y = Math.round(((1 - p.y) / 2) * h), m = Math.max(16, 0.06 * Math.min(w, h));
      const bw = el.offsetWidth, bh = el.offsetHeight, top = Math.max(m, typeof topFree === "function" ? topFree() : topFree);
      const clampX = (v) => Math.min(Math.max(m, v), w - m - bw), y0 = Math.min(Math.max(top, y - bh - 6), h - m - bh);
      const hits = (xx, yy) => placed.some((r) => xx < r.x + r.w + 4 && xx + bw + 4 > r.x && yy < r.y + r.h + 4 && yy + bh + 4 > r.y);
      let lx = clampX(x - bw / 2), ly = y0, found = false;
      for (const cx of [clampX(x - bw / 2), clampX(x + 14), clampX(x - bw - 14)]) {
        for (let yy = y0; yy >= top && !found; yy -= bh + 6) if (!hits(cx, yy)) { lx = cx; ly = yy; found = true; }
        if (found) break;
      }
      if (!found) { lx = clampX(x - bw / 2); ly = y0; for (let k = 0; k < 8 && hits(lx, ly); k++) ly += bh + 6; }
      placed.push({ x: lx, y: ly, w: bw, h: bh });
      const ex = Math.min(Math.max(x, lx), lx + bw), ey = Math.min(Math.max(y, ly), ly + bh), c = l.sensor ? LABEL_COLOR[l.sensor] : null;
      if (Math.hypot(x - ex, y - ey) > 10) lines.push(`<line x1="${ex}" y1="${ey}" x2="${x}" y2="${y}" stroke="${c || "#B5C0CB"}" stroke-opacity="0.6" stroke-width="1"/><circle cx="${x}" cy="${y}" r="2.5" fill="${c || "#EEF2F6"}"/>`);
      el.style.transform = `translate(${lx}px, ${ly}px)`;
    }
    for (const [id, el] of els) if (!seen.has(id)) el.style.display = "none";
    svg.innerHTML = lines.join("");
  };
}
