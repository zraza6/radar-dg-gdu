// Entry point. Each section initialises independently, so one failure never blanks the page.
import { $, once, countUp, reduced } from "./core.js";
import { initSquircles } from "./squircle.js";
import { initNav } from "./nav.js";
import { initHero } from "./hero.js";
import { initScenarios } from "./scenarios.js";
import { initHow } from "./how.js";
import { initLab } from "./lab.js";
import { initCfar } from "./cfar.js";
import { initResults } from "./results.js";
import { initPhysics } from "./physics-view.js";
import { initBeyond } from "./beyond.js";
import { initTour } from "./tour.js";
import { initSensor } from "./sensor.js";

const run = (name, fn) => { try { fn(); } catch (e) { console.error(`[${name}]`, e); } };

run("nav", initNav);
run("hero", initHero);
run("why", () => {
  const el = $("#whyCount"), to = parseFloat(el.dataset.to);
  el.style.minWidth = "3.6ch";
  if (!reduced.matches) el.textContent = "0.00";
  once(el, () => countUp(el, to, { duration: 1200, decimals: 2 }), 0.6);
});
run("scenarios", initScenarios);
run("how", initHow);
run("sensor", initSensor);
run("lab", initLab);
run("cfar", initCfar);
run("results", initResults);
run("physics", initPhysics);
run("beyond", initBeyond);
run("tour", initTour);
run("squircles", () => initSquircles());
