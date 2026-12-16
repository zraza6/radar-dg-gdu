import React from "react";
import "@fontsource-variable/archivo/wdth.css";
import {
  AbsoluteFill, Sequence, OffthreadVideo, Img, Audio, staticFile, useCurrentFrame,
  interpolate, Easing,
} from "remotion";

/* Tokens taken from the website itself (video-shotcraft rule: the film grows out of the product). */
const C = { bg: "#1a2430", deep: "#121a23", panel: "#212d3a", ink: "#eef2f5", ink2: "#a9b6c3",
  amber: "#f0a23b", radar: "#4cc3ff", lidar: "#ff7d5c", ok: "#43d39a", bad: "#ff5d6c", cam: "#e8d27a" };
const FONT = "'Archivo Variable', system-ui, sans-serif";
const BEAT = 13.93;                          // cat-walk.mp3, 129 BPM, measured
export const B = (n: number) => Math.round(n * BEAT);
const CUT = [0, B(11), B(22), B(34), B(47), B(54), B(67), B(75), B(82), B(93)];
export const TOTAL = CUT[CUT.length - 1];

const clamp = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
const outExpo = Easing.bezier(0.16, 1, 0.3, 1);
const flyEase = Easing.bezier(0.3, 0, 0.2, 1);
const settleEase = Easing.bezier(0.3, 0, 0.25, 1.15);
const ramp = (f: number, a: number, b: number, e = outExpo) => interpolate(f, [a, b], [0, 1], { ...clamp, easing: e });

const Title: React.FC<{ children: React.ReactNode; size?: number; w?: number; style?: React.CSSProperties }> = ({ children, size = 120, w = 125, style }) => (
  <div style={{ fontFamily: FONT, fontWeight: 850, fontSize: size, lineHeight: 0.98, letterSpacing: "-0.02em", fontStretch: `${w}%`, color: C.ink, ...style }}>{children}</div>
);

/* ---------- S1: text-as-mask opening, the road seen through the letters ---------- */
const Opening: React.FC = () => {
  const f = useCurrentFrame();
  const inT = ramp(f, 0, 22);
  const zoom = interpolate(f, [72, 112], [1, 9], { ...clamp, easing: Easing.bezier(0.55, 0, 0.9, 0.4) });
  const veil = interpolate(f, [96, 116], [1, 0], clamp);
  const sub = ramp(f, 118, 140);
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      <OffthreadVideo src={staticFile("hero.mp4")} muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.3)", transformOrigin: "50% 0%",
        filter: `brightness(${interpolate(f, [0, 96, 116], [2.1, 2.1, 1.15], clamp)}) contrast(1.1)` }} />
      {/* knockout layer: white letters on black, multiplied over the video */}
      <AbsoluteFill style={{ background: "#000", mixBlendMode: "multiply", opacity: veil, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ transform: `scale(${zoom})`, transformOrigin: "52% 58%", textAlign: "center" }}>
          <Title size={230} style={{ color: "#fff", opacity: inT, filter: `blur(${(1 - inT) * 18}px)`, transform: `translateY(${(1 - inT) * 40}px)` }}>Seeing through<br />the rain</Title>
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ justifyContent: "flex-end", padding: "0 120px 110px" }}>
        <div style={{ opacity: sub, transform: `translateY(${(1 - sub) * 24}px)`, fontFamily: FONT, color: C.ink, fontSize: 46, fontWeight: 600, maxWidth: 1200 }}>
          The wiper clears the glass for a second.<br /><span style={{ color: C.radar }}>The radar never needed it.</span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- S2: weather words on the beat ---------- */
const WORDS: [string, string][] = [["Rain", C.radar], ["Fog", "#c9d3dd"], ["Snow", "#ffffff"], ["Night", C.cam], ["Glare", C.amber], ["Dust", C.lidar]];
const Weather: React.FC = () => {
  const f = useCurrentFrame();
  const l1 = ramp(f, 0, 18);
  const w0 = B(2);                         // first word on a beat
  const idx = Math.floor((f - w0) / BEAT);
  const q = ramp(f, B(8), B(8) + 16);
  return (
    <AbsoluteFill style={{ background: C.bg, padding: "120px 140px", justifyContent: "center" }}>
      <div style={{ opacity: l1 * (1 - q), fontFamily: FONT, color: C.ink2, fontSize: 52, fontWeight: 500, marginBottom: 30 }}>Every sensor has a weakness.</div>
      <div style={{ height: 300, position: "relative", opacity: 1 - q }}>
        {WORDS.map(([wd, col], i) => {
          if (idx !== i && idx !== i - 1) return null;
          const s = w0 + i * BEAT, t = ramp(f, s, s + 9, Easing.bezier(0.2, 0.9, 0.3, 1.25)), out = ramp(f, s + BEAT, s + BEAT + 6);
          return (
            <div key={wd} style={{ position: "absolute", left: 0, top: 0, transform: `translateY(${(1 - t) * -90 + out * 70}px)`, opacity: t * (1 - out), filter: `blur(${out * 10}px)` }}>
              <Title size={260} style={{ color: col }}>{wd}.</Title>
              <div style={{ height: 14, width: 420 * t, background: col, marginTop: 10, borderRadius: 7 }} />
            </div>
          );
        })}
      </div>
      <AbsoluteFill style={{ padding: "0 140px", justifyContent: "center", opacity: q }}>
        <Title size={124} style={{ transform: `translateY(${(1 - q) * 30}px)` }}>Which sensor still sees<br />the danger in time?</Title>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- S3: deck-deal-flyin, 13 scenarios ---------- */
const CARDS = [["highway-rain", "Highway, heavy rain"], ["night-pedestrian", "City at night"], ["fog", "Dense fog"], ["snow", "Snowstorm"], ["glare", "Low sun glare"], ["occluded-child", "Child behind a car"], ["tunnel", "Tunnel, many radars"], ["parking", "Reversing"], ["deer", "Deer at night"], ["drone-wire", "Drone in fog"], ["harbour", "Harbour at night"], ["warehouse", "Dusty warehouse"], ["rail", "Level crossing"]];
const Deck: React.FC = () => {
  const f = useCurrentFrame();
  const CW = 196, CH = 262, cols = 7, gx = 22, gy = 58;
  const gridW = cols * CW + (cols - 1) * gx;
  const cue = (k: number) => 36 + 4 * k - 0.0792 * k * (k - 1);           // hard-accelerating deal (recipe)
  const pre = interpolate(f, [24, 36], [0, 1], { ...clamp, easing: Easing.out(Easing.quad) }) * (f < 36 ? 1 : 0);
  const camRX = interpolate(f, [0, 70, 168], [34, 22, 16], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const camZ = interpolate(f, [0, 70, 168], [-8, -3, -2], clamp);
  const camS = interpolate(f, [0, 70, 168], [1.12, 0.98, 1.0], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  let landed = 0;
  const cap = ramp(f, cue(12) + 14, cue(12) + 34);
  return (
    <AbsoluteFill style={{ background: `radial-gradient(1200px 700px at 30% 55%, #26384a, ${C.deep})` }}>
      <AbsoluteFill style={{ perspective: 1800 }}>
        <div style={{ position: "absolute", left: "50%", top: 470, width: gridW, height: 2 * CH + gy, marginLeft: -gridW / 2, marginTop: -(2 * CH + gy) / 2,
          transform: `scale(${camS}) rotateX(${camRX}deg) rotateZ(${camZ}deg)`, transformStyle: "preserve-3d" }}>
          {CARDS.map(([id, name], k) => {
            const r = Math.floor(k / cols), c = k % cols;
            const tx = c * (CW + gx) + (r === 1 ? (CW + gx) / 2 : 0), ty = r * (CH + gy);
            const px = -340 + ((((k * 7) % 9) - 4) * 2), py = CH / 2 + ((((k * 5) % 7) - 3) * 2), pz = (12 - k) * 3;   // pile at the left, deterministic jitter
            const s = cue(k), fly = ramp(f, s, s + 8, flyEase), set = ramp(f, s + 8, s + 12, settleEase);
            if (f >= s + 8) landed++;
            const x = interpolate(fly, [0, 1], [px, tx]), y = interpolate(fly, [0, 1], [py - (k === 12 ? pre * 30 : 0) + pre * 48, ty]);
            const z = f < s ? pz - pre * 20 : Math.sin(Math.PI * fly) * 110 * (1 - set * 0);
            const sc = f < s ? 1 : 1 + 0.06 * Math.sin(Math.PI * fly) - 0.004 * (1 - Math.abs(set * 2 - 1)) * (set < 1 ? 1 : 0);
            const rot = f < s ? ((((k * 3) % 7) - 3)) : interpolate(fly, [0, 1], [((((k * 3) % 7) - 3)), 0]);
            const shadow = f >= s + 8 ? interpolate(f, [s + 8, s + 14], [32, 2], clamp) : 32;
            return (
              <div key={id} style={{ position: "absolute", left: 0, top: 0, width: CW, height: CH, borderRadius: 10, overflow: "hidden", background: C.panel,
                transform: `translate3d(${x}px, ${y}px, ${z}px) rotateZ(${rot}deg) scale(${sc})`, boxShadow: `0 ${shadow}px ${shadow * 1.6}px rgba(0,0,0,.45)`, zIndex: f < s ? k : 100 + k }}>
                <Img src={staticFile(`card_${id}.jpg`)} style={{ width: "100%", height: CH - 46, objectFit: "cover", display: "block" }} />
                <div style={{ height: 46, padding: "0 12px", display: "flex", alignItems: "center", fontFamily: FONT, fontWeight: 700, fontSize: 19, color: C.ink, fontStretch: "112%" }}>{name}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 120, bottom: 90, opacity: cap, transform: `translateY(${(1 - cap) * 30}px)` }}>
        <Title size={84}>13 situations. 4 sensors.</Title>
        <div style={{ fontFamily: FONT, fontSize: 34, color: C.ink2, marginTop: 14 }}>Roads, air, sea, a warehouse and a level crossing</div>
      </div>
      <div style={{ position: "absolute", right: 120, bottom: 96, fontFamily: FONT, fontSize: 40, fontWeight: 700, color: C.amber, fontVariantNumeric: "tabular-nums" }}>{landed} / 13</div>
    </AbsoluteFill>
  );
};

/* digit roll for big numbers */
const Roll: React.FC<{ value: number; from?: number; start: number; dur?: number; color: string; size: number; suffix?: string }> = ({ value, from = 0, start, dur = 26, color, size, suffix = "" }) => {
  const f = useCurrentFrame(), t = ramp(f, start, start + dur, Easing.bezier(0.2, 0.8, 0.2, 1));
  const v = from + (value - from) * t, digits = String(Math.round(value)).length;
  const cols = Array.from({ length: digits }, (_, i) => {
    const place = Math.pow(10, digits - 1 - i);
    const d = (Math.floor(v / place) % 10) + Math.max(0, (v % place) - (place - 1));   // odometer: a digit only turns while the lower ones wrap
    return (
      <span key={i} style={{ display: "inline-block", height: size * 1.0, overflow: "hidden", verticalAlign: "top" }}>
        <span style={{ display: "block", transform: `translateY(${-d * size}px)` }}>
          {Array.from({ length: 11 }, (_, n) => <span key={n} style={{ display: "block", height: size, lineHeight: `${size}px` }}>{n % 10}</span>)}
        </span>
      </span>
    );
  });
  return <span style={{ display: "inline-flex", alignItems: "flex-end", fontFamily: FONT, fontWeight: 850, fontSize: size, color, fontStretch: "118%", fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{cols}<span style={{ fontSize: size * 0.45, marginLeft: size * 0.08, paddingBottom: size * 0.08 }}>{suffix.trim()}</span></span>;
};

/* ---------- S4: real page capture in a tilted plane + read-outs ---------- */
const Highway: React.FC = () => {
  const f = useCurrentFrame();
  const enter = ramp(f, 0, 26);
  const push = interpolate(f, [0, 180], [1, 1.07], { ...clamp, easing: Easing.in(Easing.quad) });
  const a = ramp(f, 58, 74), b = ramp(f, 74, 90), cap = ramp(f, 8, 30);
  return (
    <AbsoluteFill style={{ background: C.bg, perspective: 2200 }}>
      <div style={{ position: "absolute", left: 70, top: 90, width: 1216 * 0.98, height: 918 * 0.98, transformOrigin: "60% 50%",
        transform: `translateX(${(1 - enter) * -120}px) rotateY(${12 - enter * 4}deg) rotateX(4deg) scale(${push})`, opacity: enter, borderRadius: 14, overflow: "hidden", boxShadow: "0 40px 90px rgba(0,0,0,.5)" }}>
        <OffthreadVideo src={staticFile("highway.mp4")} muted style={{ width: "100%", height: "100%" }} />
      </div>
      <div style={{ position: "absolute", left: 1330, top: 150, width: 520 }}>
        <div style={{ opacity: cap, fontFamily: FONT, color: C.ink2, fontSize: 32, lineHeight: 1.35 }}>Highway, 40 mm/h of rain, 110 km/h.<br />The stopped car is detected by:</div>
        <div style={{ marginTop: 60, opacity: a, transform: `translateY(${(1 - a) * 40}px)` }}>
          <div style={{ fontFamily: FONT, color: C.radar, fontSize: 34, fontWeight: 700 }}>Radar</div>
          <Roll value={157} start={58} color={C.radar} size={150} suffix=" m" />
        </div>
        <div style={{ marginTop: 40, opacity: b, transform: `translateY(${(1 - b) * 40}px)` }}>
          <div style={{ fontFamily: FONT, color: C.lidar, fontSize: 34, fontWeight: 700 }}>LiDAR</div>
          <Roll value={69} start={74} color={C.lidar} size={150} suffix=" m" />
        </div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- S5: quad split, staggered events ---------- */
const QUADS: [string, string, number][] = [["q_drone-wire", "Drone in fog", 6], ["q_harbour", "Ferry at night", 11], ["q_warehouse", "Robot in dust", 16], ["q_rail", "Train in snow", 21]];
const Quad: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.deep, display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr 1fr", gap: 8, padding: 8 }}>
      {QUADS.map(([src, lab, at], i) => {
        const t = ramp(f, at, at + 8, Easing.bezier(0.2, 0.9, 0.3, 1.3));
        const whip = i === 3 ? 1 + 0.5 * ramp(f, 37, 47, Easing.in(Easing.quad)) : 1 + 0.06 * (f / 97);
        const blur = i === 3 ? 5 * Math.sin(Math.PI * ramp(f, 37, 47, Easing.linear)) : 0;
        return (
          <div key={src} style={{ position: "relative", overflow: "hidden", borderRadius: 18, background: C.panel }}>
            <OffthreadVideo src={staticFile(`${src}.mp4`)} muted style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 70%", transform: `scale(${whip})`, filter: `blur(${blur}px)` }} />
            <div style={{ position: "absolute", left: 30, bottom: 26, opacity: t, transform: `translateY(${(1 - t) * -50}px)`, background: "rgba(26,36,48,.9)", padding: "10px 20px", borderRadius: 8, borderLeft: `6px solid ${C.amber}` }}>
              <Title size={52} w={112}>{lab}</Title>
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------- S6: the AI lab, spotlight on the two predictions ---------- */
const Lab: React.FC = () => {
  const f = useCurrentFrame();
  const enter = ramp(f, 0, 22), cap = ramp(f, 6, 28);
  const spot = ramp(f, 64, 84, Easing.inOut(Easing.cubic));
  const sA = ramp(f, 92, 102, Easing.bezier(0.2, 0.9, 0.3, 1.3)), sB = ramp(f, 108, 118, Easing.bezier(0.2, 0.9, 0.3, 1.3));
  const W = 1216 * 1.4, H = 494 * 1.4, L = (1920 - W) / 2, T = 290;
  const focus = { x: L + W * 0.69, w: W * 0.31 };
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <div style={{ position: "absolute", left: 120, top: 60, opacity: cap }}>
        <Title size={64}>A real neural network, live in the browser.</Title>
        <div style={{ fontFamily: FONT, fontSize: 34, color: C.ink2, marginTop: 12 }}>Both models were trained without ever seeing rain. Rain is now on.</div>
      </div>
      <div style={{ position: "absolute", left: L, top: T, width: W, height: H, opacity: enter, transform: `translateY(${(1 - enter) * 40}px)`, borderRadius: 12, overflow: "hidden" }}>
        <OffthreadVideo src={staticFile("lab.mp4")} muted style={{ width: "100%", height: "100%" }} />
      </div>
      {/* spotlight: darken everything except the prediction card */}
      <div style={{ position: "absolute", left: L, top: T, width: focus.x - L, height: H, background: `rgba(12,18,24,${0.72 * spot})` }} />
      <div style={{ position: "absolute", left: focus.x, top: T, width: focus.w, height: H, boxShadow: `0 0 0 ${4 * spot}px ${C.amber}`, borderRadius: 10 }} />
      <div style={{ position: "absolute", left: 120, top: T + H + 34, display: "flex", gap: 40 }}>
        <div style={{ opacity: sA, transform: `translateY(${(1 - sA) * -30}px)`, fontFamily: FONT, fontSize: 46, fontWeight: 800, color: C.bad }}>Standard model: fooled by rain</div>
        <div style={{ opacity: sB, transform: `translateY(${(1 - sB) * -30}px)`, fontFamily: FONT, fontSize: 46, fontWeight: 800, color: C.ok }}>Physics-trained: still pedestrian</div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- S7: the result ---------- */
const Result: React.FC = () => {
  const f = useCurrentFrame();
  const lab = ramp(f, 0, 18), sub = ramp(f, 56, 76);
  return (
    <AbsoluteFill style={{ background: C.bg, padding: "0 140px", justifyContent: "center" }}>
      <div style={{ opacity: lab, fontFamily: FONT, fontSize: 46, color: C.ink2, fontWeight: 600 }}>Accuracy on a rain the model has never seen</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 50, marginTop: 10 }}>
        <span style={{ fontFamily: FONT, fontWeight: 850, fontSize: 200, color: C.ink2, fontStretch: "118%", opacity: lab }}>66 %</span>
        <span style={{ fontFamily: FONT, fontSize: 120, color: C.ink2, opacity: ramp(f, 14, 26) }}>→</span>
        <Roll value={93} from={66} start={22} dur={30} color={C.ok} size={260} suffix=" %" />
      </div>
      <div style={{ opacity: sub, transform: `translateY(${(1 - sub) * 20}px)`, fontFamily: FONT, fontSize: 40, color: C.ink, marginTop: 30, maxWidth: 1400 }}>
        Physics-based weather randomisation adds what the training data was missing.
      </div>
    </AbsoluteFill>
  );
};

/* ---------- S8: beyond the road ---------- */
const Beyond: React.FC = () => {
  const f = useCurrentFrame(), t = ramp(f, 0, 20), v = ramp(f, 8, 30);
  return (
    <AbsoluteFill style={{ background: C.bg, padding: "0 120px", flexDirection: "row", alignItems: "center", gap: 70 }}>
      <div style={{ flex: "0 0 700px", opacity: t, transform: `translateX(${(1 - t) * -40}px)` }}>
        <Title size={92}>Far from any road</Title>
        <div style={{ fontFamily: FONT, fontSize: 38, color: C.ink2, marginTop: 20, lineHeight: 1.35 }}>A 60 GHz radar on a wall reads breathing and heartbeat from the phase of its echo. No camera needed.</div>
      </div>
      <div style={{ width: 508 * 1.9, height: 322 * 1.9, borderRadius: 14, overflow: "hidden", opacity: v, transform: `scale(${0.94 + 0.06 * v})` }}>
        <OffthreadVideo src={staticFile("vital.mp4")} muted style={{ width: "100%", height: "100%" }} />
      </div>
    </AbsoluteFill>
  );
};

/* ---------- S9: outro lock-up, held ---------- */
const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const t = ramp(f, 0, 24), l1 = ramp(f, 20, 40), l2 = ramp(f, 30, 50), bar = ramp(f, 10, 60, Easing.inOut(Easing.cubic));
  return (
    <AbsoluteFill style={{ background: C.deep, padding: "0 140px", justifyContent: "center" }}>
      <Title size={150} style={{ opacity: t, transform: `scale(${1.08 - 0.08 * t})`, transformOrigin: "left center", filter: `blur(${(1 - t) * 12}px)` }}>Seeing through<br />the rain</Title>
      <div style={{ width: 640 * bar, height: 12, background: C.amber, borderRadius: 6, margin: "40px 0 36px" }} />
      <div style={{ opacity: l1, fontFamily: FONT, fontSize: 46, color: C.ink, fontWeight: 600 }}>zraza6.github.io/radar-dg-gdu</div>
      <div style={{ opacity: l2, fontFamily: FONT, fontSize: 34, color: C.ink2, marginTop: 14 }}>Code: github.com/zraza6/radar-dg-gdu<br />Serafim Raza, Technical University of Cluj-Napoca</div>
    </AbsoluteFill>
  );
};

const SCENES = [Opening, Weather, Deck, Highway, Quad, Lab, Result, Beyond, Outro];

export const Promo: React.FC = () => {
  const f = useCurrentFrame();
  const music = interpolate(f, [0, 20, TOTAL - 50, TOTAL - 5], [0, 0.55, 0.55, 0], clamp);
  return (
    <AbsoluteFill style={{ background: C.deep }}>
      {SCENES.map((S, i) => (
        <Sequence key={i} from={CUT[i]} durationInFrames={CUT[i + 1] - CUT[i]}><S /></Sequence>
      ))}
      <Audio src={staticFile("audio/cat-walk.mp3")} startFrom={54} volume={music} />
      {CUT.slice(1, -1).map((c, i) => (
        <Sequence key={"cut" + i} from={c - 2} durationInFrames={20}><Audio src={staticFile("audio/transition-snap.mp3")} volume={0.35} /></Sequence>
      ))}
      <Sequence from={72} durationInFrames={40}><Audio src={staticFile("audio/transition-soft.mp3")} volume={0.6} /></Sequence>
      <Sequence from={CUT[2] + 34} durationInFrames={40}><Audio src={staticFile("audio/swoosh-quick.mp3")} volume={0.5} /></Sequence>
      <Sequence from={CUT[2] + 66} durationInFrames={40}><Audio src={staticFile("audio/swoosh-quick.mp3")} volume={0.35} /></Sequence>
      <Sequence from={CUT[5] + 92} durationInFrames={20}><Audio src={staticFile("audio/click-camera.mp3")} volume={0.5} /></Sequence>
      <Sequence from={CUT[5] + 108} durationInFrames={20}><Audio src={staticFile("audio/click-camera.mp3")} volume={0.45} /></Sequence>
      <Sequence from={CUT[6] + 46} durationInFrames={60}><Audio src={staticFile("audio/impact-cine.mp3")} volume={0.6} /></Sequence>
    </AbsoluteFill>
  );
};
