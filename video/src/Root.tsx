import React from "react";
import { Composition } from "remotion";
import { Promo, TOTAL, FPS } from "./Promo";
export const Root: React.FC = () => (
  <>
    <Composition id="Promo" component={Promo} durationInFrames={TOTAL} fps={FPS} width={1920} height={1080} defaultProps={{ vertical: false }} />
    <Composition id="PromoVertical" component={Promo} durationInFrames={TOTAL} fps={FPS} width={1080} height={1920} defaultProps={{ vertical: true }} />
  </>
);
