---
name: Personagens Cartoon 3D
description: Cria e dirige o elenco de personagens cartum em 3D dos shorts animados (cabeça branca grande, corpo de feijão, membros finos, chapéu e roupa de época), com expressões, gestos e poses em cada cena. Usa o motor Animated Shorts (scenes.json com characterStyle "3d").
version: 1.1
specialty: audiovisual
---

# Personagens Cartoon 3D — elenco dos shorts animados

Esta skill complementa **Animated Shorts**: o fluxo de produção (roteiro → scenes.json → stills → voz → som → render) é o mesmo. Aqui está o que muda: como criar, revisar e dirigir os personagens para o resultado parecer um desenho animado 3D de verdade, e não bonecos parados.

## O personagem (o kit desenha sozinho)

O motor monta cada personagem em 3D a partir do `cast` do scenes.json:

- **Cabeça:** esfera branca grande (≈ 45% da altura), contorno preto grosso, olhos, sobrancelhas e boca animados (piscam e falam sozinhos).
- **Corpo:** forma de feijão com a roupa pintada (casaco, colete, gravata, botões, corrente).
- **Membros:** braços e pernas finos pretos, mãos brancas redondas, sapatos pretos.
- **Chapéu 3D:** `top`, `bowler`, `flatcap`, `stripecap`, `cabbie`, `boater`, `helmet` ou `none`.
- Sombra real, iluminação do cenário e vista de qualquer ângulo (a câmera pode girar em volta).

No scenes.json, deixe `"characterStyle": "3d"` (é o padrão). `"2d"` só existe para episódios antigos.

## Criando o elenco (cast)

1. **Silhueta única:** cada personagem tem um chapéu diferente **e** uma cor de casaco diferente. Quem assiste no celular precisa distinguir em meio segundo.
2. **Cores:** casacos saturados e contrastantes entre si (azul-marinho `#2f3b5c`, verde-oliva `#4f6b3a`, laranja-tijolo `#c2562e`, roxo-vinho `#4a2f5a`, mostarda `#c9a227`). Evite preto e cinza puros no casaco.
3. **Personalidade em 2–4 detalhes:** `collar` (vest/tie/bowtie/shirt), `pattern` (pinstripe para o chefe, dots para o atrapalhado), `chain`, `moustache`, `beard`, `whiskers`, `glasses`, `hairStyle` + `hair`.
4. **Tamanho:** `height` 0.75–1.0 (criança/baixinho ~0.8); `wide` 0.85–1.25 para magro/robusto.
5. **Originalidade:** crie personagens próprios. Não copie personagens de canais, desenhos ou marcas existentes.

Exemplo:

```json
"cast": {
  "chefe": { "hat": "top", "hatColor": "#1c1c22", "band": "#7a2a3a", "coat": "#4a2f5a", "vest": "#d9d2c0", "collar": "vest", "chain": true, "glasses": true, "whiskers": true, "hair": "#d9d4c8" },
  "maquinista": { "hat": "stripecap", "hatColor": "#2d4fb0", "band": "#e8e4dc", "coat": "#c2562e", "collar": "shirt", "pattern": "dots", "hair": "#2a1a12", "hairStyle": "fringe", "height": 0.9 }
}
```

## Voz de cada personagem (modos dialogue e mixed)

Quando o usuário escolher personagens falando (voiceMode `dialogue` ou `mixed`, ver skill Animated Shorts), dê a cada um uma voz Kokoro que combine com o visual e diferente das outras: chefe/aristocrata → `bm_george`; vendedor esperto → `am_puck`; durão → `am_fenrir` ou `am_onyx`; jovem → `am_liam`/`af_sky`; senhora elegante → `bf_emma`. Grave em `cast.<nome>.voice` (e `speed` 0.9–1.2 se quiser alguém mais lento ou acelerado). No modo misto, nenhuma pode ser igual à do narrador.

## Revisão do elenco (obrigatória)

`generate_video_stills` gera, além dos stills, a **folha de elenco 3D** (`cast.png`) com cada personagem em 4 expressões. Mostre ao usuário junto com o still piloto. Se dois personagens se confundem ou algum detalhe ficou estranho, ajuste o `cast` antes de gerar as demais cenas.

## Dirigindo os personagens em cada cena

Nunca deixe um personagem "neutro e parado" em todas as cenas. Para cada ator na cena, decida:

| Campo | Uso |
|---|---|
| `action` | `talk` para quem fala a fala da tomada; `stand`; `walk_left`/`walk_right` para entrar; `sit` (sentado num banquinho); `crouch` (agachado examinando algo no chão/trilho) |
| `eyes` + `mouth` | combine com a emoção: ironia `smug`+`flat`; susto `wide`+`o`; raiva `angry`+`teeth`; alegria `happy`+`grin`; tristeza `sad`+`frown`; tédio `half`+`flat` |
| `armL` / `armR` | gesto: `point` (acusar/mostrar), `hips` (autoridade), `up` (pânico/comemoração), `shrug` (dúvida), `wave`, `cross`, `hold` + `prop` |
| `lean` | 0.4–0.8 inclina o tronco para a câmera (close de confronto, segredo); negativo para recuar de susto |
| `turn` | -1..1 gira o corpo em 3/4. Com 2+ personagens na frente eles já se viram um para o outro; use `turn` só para forçar outra direção |
| `emotion` | `fume` (rosto roxo + fumaça, raiva), `sweat` (gota, nervoso), `sparkle` (brilho, orgulho) — no máximo 1 por cena |
| `look` | -1..1 desvia o olhar (cúmplice, culpado) |

Regras de ritmo (estilo de referência dos shorts):

- Em ~1 de cada 3 tomadas o personagem principal está em **close** com `lean` e expressão forte.
- Use `sit` ou `crouch` pelo menos uma vez a cada 6 tomadas para quebrar a pose em pé.
- Em diálogo, alterne quem fala (`talk`) e dê reação ao outro (`eyes`/`mouth` diferentes).
- Gesto sempre que a fala tiver verbo de ação ("olha isso", "nunca", "dobrou") — `point`, `up`, `shrug`.

## Checklist antes de aprovar os stills

- [ ] cast.png: todos distinguíveis pela silhueta e cor
- [ ] nenhum personagem cortado ou minúsculo no quadro
- [ ] o rosto de quem fala está nítido (o foco acompanha o primeiro ator da frente)
- [ ] pelo menos uma pose `sit`/`crouch` e alguns closes com `lean`
- [ ] expressões variam ao longo do vídeo

Depois siga o fluxo da skill Animated Shorts até o MP4: acompanhe a renderização com `get_video_job` usando `waitSeconds=240`, repetindo enquanto estiver em andamento, e só encerre com o MP4 validado.
