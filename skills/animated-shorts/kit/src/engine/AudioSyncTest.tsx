import React from "react";
import { AbsoluteFill, Audio, staticFile } from "remotion";
import { Captions } from "./Captions";
import timing from "../../episodes/kokoro-test/timing.json";

const words = timing.shots.flatMap((shot) => shot.words);

export const AUDIO_SYNC_TEST_FRAMES = Math.ceil((timing.total + 0.5) * 30);

export const AudioSyncTest: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#202020" }}>
      <Audio src={staticFile("kokoro-test/voice.wav")} />
      <Captions words={words} />
    </AbsoluteFill>
  );
};
