// Seeing through the rain: the promo film. Every colour, font, radius, curve and duration comes
// from brand/tokens.json (via src/tokens.ts). Every cut and caption sits on a word boundary of
// the voice-over (docs/assets/tour.json, the same timings the website tour uses).
//
// Anti-jitter rules (master prompt 6.2): only transform/opacity move, translations are rounded
// to whole pixels every frame, stills never change resolution inside a shot, no randomness.
import React from "react";
import {
  AbsoluteFill, Audio, Easing, OffthreadVideo, Sequence, getStaticFiles, interpolate,
  staticFile, useCurrentFrame, useVideoConfig, getInputProps, Img,
} from "remotion";
import { T } from "./tokens";
import "./fonts";
import tour from "../../docs/assets/tour.json";

export const FPS = T.motion.fps;
export const VO_START = 3; // seconds: the voice starts after the sensor opening
const sec = (s: number) => Math.round(s * FPS);
const W = (word: string, nth = 0) => { // time (s, film clock) of a word in the voice-over
  const hits = (tour.words as [string, number][]).filter(([w]) => w === word);
  return VO_START + hits[nth][1];
};
const VO_END = VO_START + (tour as any).duration;
export const TOTAL = sec(60);

const C = T.color;
const bez = (a: readonly number[]) => Easing.bezier(a[0], a[1], a[2], a[3]);
const E_IO = bez(T.motion.easeInOut), E_OUT = bez(T.motion.easeOut), E_SWEEP = bez(T.motion.easeSweep);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const FONT_D = `"${T.font.display}", system-ui, sans-serif`, FONT_T = `"${T.font.text}", system-ui, sans-serif`;

// ---------------------------------------------------------------- shots
type Move = "push" | "pull" | "left" | "right" | "rise" | "fall" | "arcL" | "arcR";
type Shot = { from: number; to: number; src: string; start?: number; move: Move; focus?: [number, number]; zoom?: number; shiftV?: number; sweepIn?: boolean; still?: boolean };

export const shots = (): Shot[] => [
  // 0–3 s: the sensor, three cuts, the camera never rests
  { from: 0, to: 1, src: "orbit.mp4", start: 0.0, move: "arcL" },
  { from: 1, to: 2, src: "orbit.mp4", start: 1.6, move: "push" },
  { from: 2, to: VO_START, src: "orbit.mp4", start: 3.6, move: "arcR" },
  // "Rain changes what a car can see." the windshield clears
  { from: VO_START, to: W("Cameras"), src: "cap/hero.mp4", start: 0, move: "push", sweepIn: true, shiftV: -0.12 },
  // "Cameras blur. LiDAR scatters."
  { from: W("Cameras"), to: W("LiDAR"), src: "cap/heroRain.mp4", start: 0.4, move: "right", shiftV: -0.12 },
  { from: W("LiDAR"), to: W("Radar"), src: "cap/physics.mp4", start: 0.6, move: "left", focus: [0.5, 0.42], zoom: 1.12 },
  // "Radar keeps its range, but the network behind it can still be fooled."
  { from: W("Radar"), to: W("but"), src: "cap/physics.mp4", start: 1.4, move: "rise", focus: [0.5, 0.42] },
  { from: W("but"), to: W("This"), src: "cap/labVerdict.mp4", start: 0.6, move: "push", focus: [0.8, 0.56], zoom: 1.3, shiftV: -0.24 },
  // "This project builds a radar from physics: chirps, echoes, and a map of distance against speed."
  { from: W("This"), to: W("chirps,"), src: "cap/chirp.mp4", start: 0, move: "push", sweepIn: true },
  { from: W("chirps,"), to: W("map"), src: "cap/chirp.mp4", start: 1.2, move: "left", focus: [0.3, 0.55], zoom: 1.2 },
  { from: W("map"), to: W("A"), src: "cap/map.mp4", start: 0.2, move: "pull", focus: [0.3, 0.55] },
  // "A small network reads that map and decides: car, pedestrian, cyclist."
  { from: W("A"), to: W("decides:"), src: "cap/net.mp4", start: 0, move: "right", focus: [0.3, 0.55], zoom: 1.14 },
  { from: W("decides:"), to: W("Then"), src: "cap/lab.mp4", start: 0.3, move: "push", focus: [0.75, 0.5], zoom: 1.08 },
  // "Then the hard test. Train on four kinds of weather. Test on one it has never seen."
  { from: W("Then"), to: W("Train"), src: "cap/bars.mp4", start: 0, move: "fall", sweepIn: true },
  { from: W("Train"), to: W("Test"), src: "cap/bars.mp4", start: 0.9, move: "right", focus: [0.4, 0.6], zoom: 1.1 },
  { from: W("Test"), to: W("On"), src: "cap/lab.mp4", start: 1.6, move: "arcL", focus: [0.3, 0.55], zoom: 1.16 },
  // "On unseen rain, the standard network gets two out of three right."
  { from: W("On"), to: W("Add"), src: "cap/labVerdict.mp4", start: 0.4, move: "push", focus: [0.8, 0.56], zoom: 1.3, shiftV: -0.24 },
  // "Add the physics of rain to training, and it rises to ninety-three percent."
  { from: W("Add"), to: W("rises"), src: "cap/labVerdict.mp4", start: 1.6, move: "left", focus: [0.86, 0.56], zoom: 1.6, shiftV: -0.24 },
  { from: W("rises"), to: W("The"), src: "cap/results.mp4", start: 0, move: "pull", focus: [0.28, 0.5] },
  // "The same idea reaches drones near power lines, ships in fog, robots in dust and trains at night."
  { from: W("The"), to: W("drones"), src: "cap/bars.mp4", start: 2.2, move: "rise", sweepIn: true },
  { from: W("drones"), to: W("ships"), src: "cap/sc-drone-wire.mp4", start: 0, move: "right" },
  { from: W("ships"), to: W("robots"), src: "cap/sc-harbour.mp4", start: 0, move: "left" },
  { from: W("robots"), to: W("trains"), src: "cap/sc-warehouse.mp4", start: 0, move: "push" },
  { from: W("trains"), to: W("Everything"), src: "cap/sc-rail.mp4", start: 0, move: "fall" },
  // "Everything runs live in your browser. Try it, break it, and read the code."
  { from: W("Everything"), to: W("Try"), src: "cap/lab.mp4", start: 1.9, move: "push", focus: [0.55, 0.55] },
  { from: W("Try"), to: W("Seeing"), src: "cap/physics.mp4", start: 0.2, move: "arcR", focus: [0.5, 0.5], zoom: 1.08 },
];

function camera(move: Move, u: number, zoom: number) {
  // small moves only: scale 1.00 -> 1.12, translate up to 4% of the frame
  const e = E_IO(u);
  const z = zoom;
  switch (move) {
    case "push": return { s: z * (1 + 0.08 * e), x: 0, y: 0, r: 0 };
    case "pull": return { s: z * (1.1 - 0.08 * e), x: 0, y: 0, r: 0 };
    case "left": return { s: z * 1.06, x: 0.03 - 0.06 * e, y: 0, r: 0 };
    case "right": return { s: z * 1.06, x: -0.03 + 0.06 * e, y: 0, r: 0 };
    case "rise": return { s: z * 1.06, x: 0, y: 0.025 - 0.05 * e, r: 0 };
    case "fall": return { s: z * 1.06, x: 0, y: -0.025 + 0.05 * e, r: 0 };
    case "arcL": return { s: z * (1.04 + 0.04 * e), x: 0.025 - 0.05 * e, y: 0, r: 0.6 - 1.2 * e };
    case "arcR": return { s: z * (1.04 + 0.04 * e), x: -0.025 + 0.05 * e, y: 0, r: -0.6 + 1.2 * e };
  }
}

const ShotView: React.FC<{ shot: Shot; dur: number; prefix: string }> = ({ shot, dur, prefix }) => {
  const f = useCurrentFrame(), { width, height } = useVideoConfig();
  const u = Math.min(1, f / Math.max(1, dur));
  const vertical = prefix === "v-";
  // vertical captures use the phone layout, so landscape focus points and zooms do not apply
  const cam = camera(shot.move, u, vertical ? 1 : shot.zoom || 1);
  const [fx, fy] = vertical ? [0.5, 0.5] : shot.focus || [0.5, 0.5];
  // vertical only: lift the capture so its key content sits above the caption band (site background below)
  const tx = Math.round(cam.x * width), ty = Math.round((cam.y + (vertical ? shot.shiftV || 0 : 0)) * height);
  const src = shot.src.startsWith("cap/") ? shot.src.replace("cap/", `cap/${prefix}`) : shot.src;
  // incoming chapter: revealed by the radar sweep (clip), same curve and duration as the website
  const sw = shot.sweepIn ? interpolate(f, [0, sec(T.motion.sweep / 1000)], [0, 100], { ...clamp, easing: E_SWEEP }) : 100;
  return (
    <AbsoluteFill style={{ clipPath: sw < 100 ? `inset(0 ${(100 - sw).toFixed(3)}% 0 0)` : undefined, background: C.surface0 }}>
      <AbsoluteFill style={{ transform: `translate(${tx}px, ${ty}px) rotate(${cam.r.toFixed(3)}deg) scale(${cam.s.toFixed(4)})`, transformOrigin: `${fx * 100}% ${fy * 100}%` }}>
        <OffthreadVideo src={staticFile(src)} startFrom={sec(shot.start || 0)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      {sw > 0 && sw < 100 && <SweepBand p={sw / 100} />}
    </AbsoluteFill>
  );
};

const SweepBand: React.FC<{ p: number }> = ({ p }) => {
  const { width } = useVideoConfig(), bw = width * T.motion.sweepBand;
  const x = Math.round(-bw + p * (width + bw));
  return <div style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: bw, transform: `translateX(${x}px)`,
    background: `linear-gradient(90deg, rgb(92 200 255 / 0), rgb(92 200 255 / .22) 70%, rgb(92 200 255 / .5) 97%, rgb(92 200 255 / 0))` }} />;
};

// ---------------------------------------------------------------- captions (burnt in, title safe)
const Captions: React.FC<{ vertical: boolean }> = ({ vertical }) => {
  const f = useCurrentFrame(), { width, height } = useVideoConfig();
  const t = f / FPS - VO_START;
  const words = tour.words as [string, number][];
  if (t < -0.1 || t > (tour as any).duration + 0.4) return null;
  let i = 0; while (i + 1 < words.length && words[i + 1][1] <= t) i++;
  let s = i; while (s > 0 && !/[.:]$/.test(words[s - 1][0])) s--;
  let e = i; while (e < words.length - 1 && !/[.:]$/.test(words[e][0])) e++;
  const S = T.safe.video, side = vertical ? S.verticalSide : S.title;
  const bottom = vertical ? height * S.verticalBottom : height * S.title;
  const size = vertical ? 46 : 38;
  return (
    <div style={{ position: "absolute", left: width * side, right: width * side, bottom, display: "flex", justifyContent: "center" }}>
      <div style={{ maxWidth: vertical ? "100%" : "62%", padding: vertical ? "22px 30px" : "18px 28px", background: "rgb(15 23 32 / .78)",
        borderRadius: T.radius.lg,
        fontFamily: FONT_T, fontSize: size, lineHeight: 1.32, fontWeight: 560, textAlign: "center", color: C.ink3, textWrap: "balance" as any }}>
        {words.slice(s, e + 1).map(([w], k) => <span key={k} style={{ color: s + k <= i ? C.ink1 : C.ink3 }}>{w}{k < e - s ? " " : ""}</span>)}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- overlays on the story beats
const BigNumber: React.FC<{ value: string; label: string; color: string; vertical: boolean }> = ({ value, label, color, vertical }) => {
  const f = useCurrentFrame(), { width, height } = useVideoConfig();
  const a = interpolate(f, [0, sec(T.motion.base / 1000)], [0, 1], { ...clamp, easing: E_OUT });
  const S = T.safe.video;
  return (
    <div style={{ position: "absolute", left: width * (vertical ? S.verticalSide : S.title), top: height * (vertical ? S.verticalTop + 0.02 : S.title),
      opacity: a, transform: `translateY(${Math.round((1 - a) * 24)}px)` }}>
      <div style={{ fontFamily: FONT_D, fontWeight: T.type.data.wght, fontStretch: `${T.type.data.wdth}%`, fontSize: vertical ? 210 : 200, lineHeight: 0.9, color, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.02em", textShadow: "0 4px 40px rgb(15 23 32 / .9)" }}>{value}</div>
      <div style={{ fontFamily: FONT_T, fontSize: vertical ? 40 : 34, color: C.ink1, marginTop: 14, maxWidth: vertical ? 760 : 620, lineHeight: 1.3,
        background: "rgb(15 23 32 / .7)", padding: "10px 18px", borderRadius: T.radius.md, display: "inline-block" }}>{label}</div>
    </div>
  );
};

const Logo: React.FC<{ size: number; draw?: number }> = ({ size, draw = 1 }) => {
  const arcs = ["M4 16 A4 4 0 0 1 8 20", "M4 13 A7 7 0 0 1 11 20", "M4 10 A10 10 0 0 1 14 20", "M4 7 A13 13 0 0 1 17 20", "M4 4 A16 16 0 0 1 20 20"];
  const drops = ["M20.06 8.8 L17.86 12", "M16.48 4.54 L14.28 7.74", "M11.67 1.76 L9.47 4.96"];
  const fr = draw * 1000; // ms into the logo animation
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth={1.5} strokeLinecap="round">
      {arcs.map((d, i) => { const u = interpolate(fr, [i * 60, i * 60 + 600], [0, 1], { ...clamp, easing: E_OUT }); return <path key={i} d={d} stroke={C.ink1} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - u} />; })}
      {drops.map((d, i) => { const u = interpolate(fr, [600 + i * 60, 900 + i * 60], [0, 1], { ...clamp, easing: E_OUT }); return <path key={i} d={d} stroke={C.sigRadar} pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - u} />; })}
    </svg>
  );
};

const Outro: React.FC<{ vertical: boolean }> = ({ vertical }) => {
  const f = useCurrentFrame(), { width, height } = useVideoConfig();
  const ms = (f / FPS) * 1000, S = T.safe.video;
  const titleA = interpolate(ms, [300, 300 + T.motion.base], [0, 1], { ...clamp, easing: E_OUT });
  const wdth = interpolate(ms, [300, 300 + T.motion.sweep], [T.type.hero.wdthFrom!, 88], { ...clamp, easing: E_SWEEP });
  const subA = interpolate(ms, [1200, 1200 + T.motion.base], [0, 1], { ...clamp, easing: E_OUT });
  // the camera keeps a slow push until the final 2 s hold
  const holdAt = TOTAL - sec(2) - sec(W("Seeing")); // final 2 s hold on the logo
  const push = interpolate(f, [0, holdAt], [1.04, 1], { ...clamp, easing: E_IO });
  return (
    <AbsoluteFill style={{ background: C.surface0 }}>
      <AbsoluteFill style={{ transform: `scale(${push.toFixed(4)})` }}>
        <div style={{ position: "absolute", left: width * (vertical ? S.verticalSide : S.title), right: width * (vertical ? S.verticalSide : S.title),
          top: vertical ? height * 0.34 : height * 0.3, display: "flex", flexDirection: "column", gap: vertical ? 40 : 36, alignItems: vertical ? "center" : "flex-start", textAlign: vertical ? "center" : "left" }}>
          <Logo size={vertical ? 132 : 112} draw={ms / 1000} />
          <div style={{ opacity: titleA, fontFamily: FONT_D, fontWeight: 560, fontStretch: `${wdth.toFixed(2)}%`, fontSize: vertical ? 120 : 132, lineHeight: 0.95, letterSpacing: "-0.01em", color: C.ink1 }}>
            Seeing through{vertical ? <br /> : " "}the rain
          </div>
          <div style={{ opacity: subA, transform: `translateY(${Math.round((1 - subA) * 16)}px)`, fontFamily: FONT_T, fontSize: vertical ? 38 : 34, lineHeight: 1.45, color: C.ink2 }}>
            zraza6.github.io/radar-dg-gdu<br />Built by Serafim Raza,{vertical ? <br /> : " "}
            <span style={{ whiteSpace: "nowrap" }}>Automation, UTCN Cluj-Napoca</span>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// small brand mark in the corner (action safe), the only place "STR" is used
const Corner: React.FC<{ vertical: boolean }> = ({ vertical }) => {
  const { width, height } = useVideoConfig(), S = T.safe.video;
  return (
    <div style={{ position: "absolute", right: width * (vertical ? S.verticalSide : S.action), top: height * (vertical ? S.verticalTop : S.action),
      display: "flex", alignItems: "center", gap: 12, opacity: 0.8, padding: "10px 16px", background: "rgb(15 23 32 / .6)", borderRadius: T.radius.md }}>
      <Logo size={34} draw={2} />
      <span style={{ fontFamily: FONT_D, fontWeight: 620, fontStretch: "88%", fontSize: 26, color: C.ink1, letterSpacing: "0.02em" }}>STR</span>
    </div>
  );
};

// red guides for ?debugSafe=1 (studio only; invisible in renders unless the prop is passed)
const SafeGuides: React.FC<{ vertical: boolean }> = ({ vertical }) => {
  const S = T.safe.video;
  const box = (l: number, t: number, r: number, b: number, c: string) => <div style={{ position: "absolute", left: `${l * 100}%`, top: `${t * 100}%`, right: `${r * 100}%`, bottom: `${b * 100}%`, outline: `2px dashed ${c}` }} />;
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{vertical ? box(S.verticalSide, S.verticalTop, S.verticalSide, S.verticalBottom, "red") : <>{box(S.action, S.action, S.action, S.action, "orange")}{box(S.title, S.title, S.title, S.title, "red")}</>}</AbsoluteFill>;
};

// ---------------------------------------------------------------- the film
export const Promo: React.FC<{ vertical?: boolean }> = ({ vertical = false }) => {
  const prefix = vertical ? "v-" : "";
  const files = getStaticFiles().map((f) => f.name);
  const hasMusic = files.includes("music.mp3");
  const debug = !!(getInputProps() as any).debugSafe;
  const list = shots();
  const chapterOverlap = sec(T.motion.sweep / 1000);
  return (
    <AbsoluteFill style={{ background: C.surface0 }}>
      {list.map((s, k) => {
        const next = list[k + 1];
        const extra = next && next.sweepIn ? chapterOverlap : 0; // outgoing shot stays under the sweep
        const dur = sec(s.to) - sec(s.from) + extra;
        return <Sequence key={k} from={sec(s.from)} durationInFrames={dur}><ShotView shot={s} dur={dur} prefix={prefix} /></Sequence>;
      })}
      {/* story beats */}
      <Sequence from={sec(W("two"))} durationInFrames={sec(W("Add")) - sec(W("two"))}>
        <BigNumber value={`${Math.round(66.3)}%`} label="standard network on simulated rain it never saw" color={C.ink1} vertical={vertical} />
      </Sequence>
      {/* the "93%" beat is the website's own odometer in the results shot (no second number on top of it) */}
      <Sequence from={sec(W("Seeing"))} durationInFrames={TOTAL - sec(W("Seeing"))}><Outro vertical={vertical} /></Sequence>
      <Sequence from={sec(VO_START)} durationInFrames={sec(W("Seeing")) - sec(VO_START)}><Corner vertical={vertical} /></Sequence>
      <Captions vertical={vertical} />
      {debug && <SafeGuides vertical={vertical} />}
      {/* sound: the voice-over, and music ducked by 10 dB under it */}
      <Sequence from={sec(VO_START)}><Audio src={staticFile("narration.mp3")} /></Sequence>
      {hasMusic && <Audio src={staticFile("music.mp3")} volume={(fr) => {
        const t = fr / FPS, fadeIn = interpolate(t, [0, 1], [0, 1], clamp), fadeOut = interpolate(t, [57, 60], [1, 0], clamp);
        const duck = interpolate(t, [VO_START - 0.4, VO_START, VO_END, VO_END + 0.6], [1, 0.316, 0.316, 1], clamp);
        return 0.5 * fadeIn * fadeOut * duck;
      }} />}
    </AbsoluteFill>
  );
};
