// Composições do kit. O episódio é escolhido pelos props ({ episode, data }), nunca editando este arquivo.
//  - Episódio por dados (novo): scripts/build-props.mjs monta { episode, data } a partir de scenes.json + timing.json.
//  - Episódio em código (legado, ex.: ep1): listado em registry.generated.ts por scripts/registry.mjs.
import React from "react";
import { AbsoluteFill, CalculateMetadataFunction, Composition } from "remotion";
import { LEGACY } from "./registry.generated";
import { SceneEpisode, SceneShotStill, sceneSpans, sceneTotalFrames } from "./scene/SceneEpisode";
import type { SceneData } from "./scene/types";
import { AudioSyncTest, AUDIO_SYNC_TEST_FRAMES } from "./engine/AudioSyncTest";
import { CastSheet } from "./scene/CastSheet";
import { CastSheet3D } from "./scene/CastSheet3D";
import { Recriacao, RECRIACAO_FRAMES } from "./lab/Recriacao";
import { Teste2D, TESTE2D_FRAMES, BolaSheet, CatalogoSheet } from "./lab/Teste2D"; // v9: aba 2D (boneco 2D no cenário 3D)
import { HumanSheet } from "./lab/HumanSheet";
import { CanonSheet, CANON_W, CANON_H } from "./scene/CanonSheet";

type EpisodeProps = { episode: string; data?: SceneData | null; captions?: boolean; music?: boolean };
type ShotProps = { episode: string; id: number; data?: SceneData | null };

const Missing: React.FC<{ text: string }> = ({ text }) => (
  <AbsoluteFill style={{ backgroundColor: "#3a0d10", color: "#fff", fontSize: 54, padding: 80, fontFamily: "sans-serif" }}>{text}</AbsoluteFill>
);

const EpisodeRouter: React.FC<EpisodeProps> = ({ episode, data, captions = true, music = true }) => {
  if (data) return <SceneEpisode data={data} captions={captions} music={music} />;
  const legacy = LEGACY[episode];
  return legacy ? <legacy.Episode captions={captions} music={music} /> : <Missing text={`Episódio "${episode}" não encontrado (sem scenes.json e sem código registrado).`} />;
};

const LongRouter: React.FC<EpisodeProps> = ({ episode, data }) => {
  if (data) return <SceneEpisode data={data} captions music />;
  const L = LEGACY[episode]?.Long;
  return L ? <L /> : <Missing text={`Versão longa de "${episode}" não encontrada.`} />;
};

const ShotRouter: React.FC<ShotProps> = ({ episode, id, data }) => {
  if (data) return <SceneShotStill data={data} id={id} />;
  const legacy = LEGACY[episode];
  return legacy ? <legacy.ShotStill id={id} /> : <Missing text={`Episódio "${episode}" não encontrado.`} />;
};

const episodeMeta: CalculateMetadataFunction<EpisodeProps> = ({ props }) => {
  const fps = 30;
  if (props.data) return { durationInFrames: sceneTotalFrames(props.data, fps), fps };
  const legacy = LEGACY[props.episode];
  return { durationInFrames: legacy ? legacy.totalFrames(fps) : 60, fps };
};
const longMeta: CalculateMetadataFunction<EpisodeProps> = ({ props }) => {
  const fps = 30;
  if (props.data) return { durationInFrames: sceneTotalFrames(props.data, fps), fps };
  const L = LEGACY[props.episode];
  return { durationInFrames: L?.longFrames ? L.longFrames(fps) : 60, fps };
};
const shotMeta: CalculateMetadataFunction<ShotProps> = ({ props }) => {
  const fps = 30;
  if (props.data) {
    const span = sceneSpans(props.data, fps).find((s) => s.id === props.id);
    return { durationInFrames: Math.max(30, span?.dur ?? 90), fps };
  }
  return { durationInFrames: 300, fps };
};

const defaults: EpisodeProps = { episode: "ep1", data: null, captions: true, music: true };

export const Root: React.FC = () => (
  <>
    <Composition id="Short" component={EpisodeRouter} width={1080} height={1920} fps={30} durationInFrames={60} defaultProps={defaults} calculateMetadata={episodeMeta} />
    <Composition id="Long" component={LongRouter} width={1920} height={1080} fps={30} durationInFrames={60} defaultProps={defaults} calculateMetadata={longMeta} />
    <Composition id="Short16x9" component={EpisodeRouter} width={1920} height={1080} fps={30} durationInFrames={60} defaultProps={{ ...defaults, captions: false }} calculateMetadata={episodeMeta} />
    <Composition id="Shot" component={ShotRouter} width={1080} height={1920} fps={30} durationInFrames={300} defaultProps={{ episode: "ep1", id: 1, data: null }} calculateMetadata={shotMeta} />
    <Composition id="ShotWide" component={ShotRouter} width={1920} height={1080} fps={30} durationInFrames={300} defaultProps={{ episode: "ep1", id: 1, data: null }} calculateMetadata={shotMeta} />
    <Composition id="CastSheet" component={CastSheet} width={1920} height={1080} fps={30} durationInFrames={1} defaultProps={{ data: null }} />
    <Composition id="CastSheet3D" component={CastSheet3D} width={1920} height={1080} fps={30} durationInFrames={1} defaultProps={{ data: null }} />
    <Composition id="Teste2D" component={Teste2D} width={1080} height={1920} fps={30} durationInFrames={TESTE2D_FRAMES} />
    <Composition id="BolaSheet" component={BolaSheet} width={1920} height={1080} fps={30} durationInFrames={1} />
    <Composition id="CatalogoSheet" component={CatalogoSheet} width={1920} height={1080} fps={30} durationInFrames={1} />
    <Composition id="Recriacao" component={Recriacao} width={1080} height={1920} fps={30} durationInFrames={RECRIACAO_FRAMES} defaultProps={{ audio: false }} />
    <Composition id="HumanSheet" component={HumanSheet} width={720} height={960} fps={30} durationInFrames={1} defaultProps={{ panel: 0 }} />
    <Composition id="CanonSheet" component={CanonSheet as any} width={CANON_W} height={CANON_H} fps={30} durationInFrames={1} defaultProps={{ name: "exemplo", spec: {} }} />
    <Composition id="AudioSyncTest" component={AudioSyncTest} width={1080} height={1920} fps={30} durationInFrames={AUDIO_SYNC_TEST_FRAMES} />
  </>
);
