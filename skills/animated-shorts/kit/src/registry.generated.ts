// ARQUIVO GERADO por scripts/registry.mjs — não edite à mão.
import type React from "react";
import * as ep1 from "./ep1/Episode";
import * as ep1_long from "./ep1/Long";

export type LegacyEpisode = {
  Episode: React.FC<{ captions?: boolean; music?: boolean }>;
  ShotStill: React.FC<{ id: number }>;
  totalFrames: (fps: number) => number;
  Long?: React.FC;
  longFrames?: (fps: number) => number;
};

export const LEGACY: Record<string, LegacyEpisode> = {
  "ep1": { Episode: ep1.Episode, ShotStill: ep1.ShotStill, totalFrames: ep1.totalFrames, Long: ep1_long.LongEpisode, longFrames: ep1_long.longFrames },
};
