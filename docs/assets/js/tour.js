// The 60-second voice-guided tour. The voice-over and its word timings live in tour.json (shared
// with the video). At each cue the page scrolls to that section; captions come from the same
// timings. Any manual scroll pauses the tour. The button only appears when the audio exists.
import { $, reduced, icon } from "./core.js";

export async function initTour() {
  const btn = $("#tourBtn");
  let T;
  try { T = await (await fetch("assets/tour.json")).json(); } catch (e) { return; }
  if (!T.ready) return; // no voice-over yet: keep the button hidden
  btn.hidden = false;
  const audio = new Audio(T.audio); audio.preload = "metadata";
  const player = $("#player"), cap = $("#pCap"), prog = $("#pProg"), resume = $("#pResume");
  let cue = -1, auto = false, sfx = null, captions = true;
  const setPlayIcon = () => { $("#pPlay").innerHTML = icon(audio.paused ? "i-play" : "i-pause"); $("#pPlay").setAttribute("aria-label", audio.paused ? "Play tour" : "Pause tour"); };

  async function start() {
    document.body.classList.add("touring");
    player.hidden = false; resume.hidden = true; cue = -1; audio.currentTime = 0;
    try { sfx = await import("../vendor/cuelume/index.js"); sfx.setVolume && sfx.setVolume(0.35); } catch (e) { sfx = null; }
    await audio.play().catch(() => {}); setPlayIcon();
  }
  function stop() { audio.pause(); player.hidden = true; resume.hidden = true; document.body.classList.remove("touring"); }
  btn.addEventListener("click", start);
  $("#pPlay").addEventListener("click", () => { audio.paused ? (audio.play(), (resume.hidden = true)) : audio.pause(); setPlayIcon(); });
  $("#pMute").addEventListener("click", (e) => { audio.muted = !audio.muted; e.currentTarget.innerHTML = icon(audio.muted ? "i-mute" : "i-sound"); e.currentTarget.setAttribute("aria-label", audio.muted ? "Unmute" : "Mute"); });
  $("#pCC").addEventListener("click", (e) => { captions = !captions; cap.style.visibility = captions ? "" : "hidden"; e.currentTarget.setAttribute("aria-pressed", String(captions)); e.currentTarget.setAttribute("aria-label", captions ? "Hide captions" : "Show captions"); });
  $("#pClose").addEventListener("click", stop);
  resume.addEventListener("click", () => { resume.hidden = true; audio.play(); setPlayIcon(); });
  audio.addEventListener("ended", () => { setPlayIcon(); setTimeout(stop, 1200); });

  // any scroll the tour did not start pauses it
  const pauseOnUser = () => { if (!auto && !audio.paused) { audio.pause(); setPlayIcon(); resume.hidden = false; } };
  addEventListener("wheel", pauseOnUser, { passive: true }); addEventListener("touchmove", pauseOnUser, { passive: true });
  addEventListener("keydown", (e) => { if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", " ", "Home", "End"].includes(e.key) && !e.target.closest("#player")) pauseOnUser(); });

  audio.addEventListener("timeupdate", () => {
    const t = audio.currentTime;
    prog.style.transform = `scaleX(${(t / (audio.duration || 60)).toFixed(4)})`;
    // captions: the current sentence, max two lines, the spoken word highlighted
    const W = T.words; let i = 0; while (i + 1 < W.length && W[i + 1][1] <= t) i++;
    let s = i; while (s > 0 && !/[.:]$/.test(W[s - 1][0])) s--;
    let e = i; while (e < W.length - 1 && !/[.:]$/.test(W[e][0])) e++;
    cap.innerHTML = W.slice(s, e + 1).map(([w], k) => `<span class="w${s + k <= i ? " on" : ""}">${w}</span>`).join(" ");
    // scroll cues
    let c = -1; T.cues.forEach(([, ct], k) => { if (t >= ct) c = k; });
    if (c !== cue && c >= 0) {
      cue = c; const el = document.getElementById(T.cues[c][0]);
      if (el) { auto = true; el.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "start" }); setTimeout(() => (auto = false), 1200); }
      sfx && sfx.play && sfx.play("navigate");
    }
  });
}
