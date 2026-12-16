// Navigation: floating bar with a sliding active pill (desktop); top bar, bottom section pill
// with progress and a sheet with every section (phone). The bar appears after the hero moment.
import { $, $$, spring, reduced } from "./core.js";

const NAMES = { top: "Seeing through the rain", why: "Why it matters", scenarios: "Scenarios", how: "How a radar sees", lab: "Lab", cfar: "CFAR",
  results: "Results", physics: "Physics", beyond: "Beyond driving", ideas: "The ideas behind it", about: "About" };

export function initNav() {
  const nav = $("#nav"), links = $$("#navLinks a"), pill = $("#navLinks .pill");
  const dock = $("#dock"), dockLabel = $("#dockLabel"), dockBar = $("#dockBar"), sheet = $("#menu");
  const sections = Object.keys(NAMES).map((id) => document.getElementById(id)).filter(Boolean);
  document.addEventListener("hero:done", () => nav.classList.remove("pre"), { once: true });
  setTimeout(() => nav.classList.remove("pre"), 4000); // never hide navigation for long

  // active section = the last one whose top passed 40% of the viewport
  let current = "top", px = null, pw = 0, anim = null;
  function movePill(id) {
    const a = links.find((l) => l.getAttribute("href") === "#" + id);
    links.forEach((l) => l.setAttribute("aria-current", String(l === a)));
    $$("#menu nav a").forEach((l) => l.setAttribute("aria-current", String(l.getAttribute("href") === "#" + id)));
    if (!a) { pill.style.opacity = 0; return; }
    const x = a.offsetLeft, w = a.offsetWidth;
    pill.style.width = w + "px"; pill.style.opacity = 1;
    if (px === null || reduced.matches) { px = x; pill.style.transform = `translateX(${x}px)`; return; }
    anim && anim.stop(); anim = spring(px, x, (v) => { px = v; pill.style.transform = `translateX(${v}px)`; });
  }
  let lastY = scrollY, raf = 0;
  function onScroll() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const y = innerHeight * 0.4;
      let id = "top";
      for (const s of sections) if (s.getBoundingClientRect().top <= y) id = s.id;
      if (id !== current) { current = id; movePill(id); dockLabel.textContent = NAMES[id]; }
      const max = document.documentElement.scrollHeight - innerHeight;
      dockBar.style.transform = `scaleX(${(scrollY / Math.max(1, max)).toFixed(4)})`;
      // the phone pill shows after the hero, hides while scrolling down, shows while scrolling up
      const pastHero = $("#why").getBoundingClientRect().top < innerHeight * 0.6;
      const down = scrollY > lastY + 2, up = scrollY < lastY - 2;
      if (!pastHero || document.body.classList.contains("touring")) dock.classList.add("hidden");
      else if (down) dock.classList.add("hidden");
      else if (up) dock.classList.remove("hidden");
      lastY = scrollY;
    });
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", () => { px = null; movePill(current); });
  onScroll();

  // phone sheet: opens from the bottom, closes on a link, Escape, backdrop tap or a swipe down
  const open = () => { if (typeof sheet.showModal === "function") sheet.showModal(); else sheet.setAttribute("open", ""); slideIn(); };
  const close = () => { slideOut().then(() => sheet.close ? sheet.close() : sheet.removeAttribute("open")); };
  function slideIn() { if (reduced.matches) return; sheet.animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }); }
  function slideOut() { if (reduced.matches) return Promise.resolve(); return sheet.animate([{ transform: "none" }, { transform: "translateY(100%)" }], { duration: 240, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" }).finished.then((a) => { setTimeout(() => sheet.getAnimations().forEach((x) => x.cancel()), 0); }); }
  $("#menuBtn").addEventListener("click", open);
  $("#dockBtn").addEventListener("click", open);
  sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest("a")) close(); });
  sheet.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  swipeToClose(sheet, $(".sheet-inner", sheet), close);
}

// drag down to dismiss: tracks the finger 1:1 and keeps the release velocity
export function swipeToClose(el, scroller, close) {
  let y0 = null, dy = 0, t0 = 0;
  el.addEventListener("touchstart", (e) => { if (scroller.scrollTop > 0) return; y0 = e.touches[0].clientY; t0 = performance.now(); dy = 0; }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (y0 === null) return; dy = Math.max(0, e.touches[0].clientY - y0);
    el.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  el.addEventListener("touchend", () => {
    if (y0 === null) return;
    const v = dy / Math.max(1, performance.now() - t0);
    y0 = null;
    if (dy > 120 || v > 0.6) { el.style.transform = ""; close(); }
    else { el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }); el.style.transform = ""; }
  });
}
