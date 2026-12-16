---
name: Animated Shorts
description: Produz shorts animados (9:16) e versões horizontais (16:9) com o kit Remotion + Three.js. O agente escreve roteiro e descreve cada cena em scenes.json com vocabulário fechado; o kit monta cenário 3D, personagens, câmera, enquadramento, efeitos, legendas e entrega o MP4 validado.
version: 5.1
specialty: audiovisual
---

# Animated Shorts — fluxo ARISE CODE (v3: cenas por dados)

## Princípio

**O agente nunca escreve código de cena.** Ele escreve texto (roteiro, falas) e dados (scenes.json) usando um vocabulário fechado. O kit transforma isso em 3D, com enquadramento automático que garante que personagens e objetos fiquem dentro do quadro. Isso torna o resultado previsível e evita render quebrado.

O kit fica em `skills/animated-shorts/kit/` (somente leitura); cada projeto recebe uma cópia em `video-production/animated-shorts/`. O ep1 é a referência de qualidade (feito à mão em código) e não deve ser editado. O episódio `exemplo` mostra um episódio completo feito só com dados.

## Personagens (v3.3)

Os personagens agora são **3D** (cabeça branca grande, corpo de feijão, membros finos, chapéu 3D, contorno grosso), visíveis de qualquer ângulo, com poses `sit`/`crouch`, `lean`, `turn` e virada automática para o parceiro de cena. O foco da câmera acompanha o rosto do primeiro ator e interiores nunca deixam o personagem minúsculo. Para criar e dirigir o elenco siga a skill **Personagens Cartoon 3D** (`skills/personagens-3d/SKILL.md`). `cast.png` (folha de elenco 3D) sai junto com os stills.

Na v3.4 os cenários já vêm decorados (estação com café, guarda-sóis, malas e bandeirinhas; deserto e cânion com cactos, semáforos, caixa d'água e cercas; escritório com estantes, quadros e plantas) e a câmera se move cerca de 2x mais. Não é preciso colocar objetos de enfeite em `props`: use `props` só para o que a história precisa (locomotiva, dinamite, placa com texto).

## Regras do estilo (v3.9) — valem para todo vídeo

1. **Personagem ocupando quase a tela toda:** em close/medium o personagem fica com 70–90% da altura do quadro. Use close/medium em pelo menos 70% das cenas; wide/establishing só para situar. Duplas em close/medium ficam juntas e escalonadas automaticamente.
2. **O protagonista aparece:** defina `"protagonist": "<id>"` no scenes.json; ele precisa estar na tela em pelo menos metade das cenas (o app recusa se não estiver). Mesmo quando a narração fala de outra coisa, ele reage em cena.
3. **Silêncio antes do susto:** na cena da revelação/virada/punchline use `"reveal": true`. O mixer corta trilha, ambiente e efeitos ~0,6 s antes (`revealGap`) e entra um impacto grave no corte (`"revealSound": "hit"` ou `"braam"`). 2 a 4 por vídeo.
4. **Grave só no impacto:** a trilha e o ambiente não têm grave; graves só em `reveal`, `explosion` e `shake`.
5. **Checagem de continuidade antes de cada roteiro:** leia a Bíblia do projeto (e, no modo SÉRIE, `series_episode_context`) e os episódios anteriores ANTES de escrever um episódio novo.
6. **Legenda = fala:** `text` é exatamente o que a voz fala, no mesmo idioma. `say` só ajusta pronúncia (números, siglas). O app recusa legenda em outro idioma.

## Estilo humano e ficha canônica (v5)
Personagem de proporção humana estilizada (`src/engine/Human3D.tsx`), definido por uma FICHA CANÔNICA (catálogo `human`):
corpo female/male, pele, olhos, cabelo (cor, penteado long_wavy/long_straight/bob/short/ponytail/bun/bald, franja), barba
(none/stubble/beard/moustache), roupa de cima (romper/tshirt/tank/shirt/sweater/dress/suit, cor, estampa none/bows/stripes/dots/plaid,
mangas), peça de baixo (shorts/pants/skirt), sapatos, acessórios (pingente, óculos, brincos), altura e porte.
Expressões: calm, neutral, smile, surprise, shock, angry, sad, worried. Poses: down, hair, mouth, hip, wave, cross, point, think.
Na SÉRIE: a Miku monta a ficha de cada personagem, gera a folha (`series_canon_sheet` → giro frente/3-4/perfil/costas + expressões),
mostra no chat e só usa o personagem depois que o usuário aprova (`series_approve_character`). Mudou a ficha → nova aprovação.
Gerar a folha à mão: `node scripts/canon-sheet.mjs --props=ficha.json --out=ficha.png`.
Idade: `age` child | teen | adult | elder (criança tem cabeça maior; idoso tem rugas e cabelo grisalho por padrão).
Animais também têm ficha: `{ "kind": "animal", "type": "dog" | ... | "grincat", "color"?, "scale"? }` (folha com 4 ângulos + 4 ações).
Biblioteca de modelos prontos: `kit/src/scene/canon-presets.json` + folhas em `kit/public/canon-presets/` (17 pessoas, 14 animais);
na SÉRIE, `series_update use_preset` ou o botão "Adicionar à série" da tela Canônicos.

## Animais (v4.1) — já inclusos, sem download
20 animais 3D animados (modelos CC0, créditos em `kit/public/animals/CREDITS.md`): dog, cat, pigeon, rat, horse, cow, pig, sheep, chicken, frog, fish, koi, bird, crow, wolf, fox, deer, zebra, llama, turtle.
O kit pinta em cores chapadas, põe contorno de tinta e olhos de desenho e ajusta a escala ao mundo dos personagens.
Na cena:
```json
"animals": [
  { "type": "dog", "action": "run", "path": "across_right", "sound": 0.4 },
  { "type": "cat", "place": "with", "with": "bob", "look": "bob", "sound": [1.2] },
  { "type": "pigeon", "count": 6, "place": "front" }
]
```
- `action`: idle, walk, run, jump, eat, fly (aves), swim (peixes), attack, death — ações parecidas são trocadas sozinhas se o modelo não tiver (eat→idle, run→walk).
- `path`: in_place, across_right, across_left, toward, away (andar/correr/voar atravessa o quadro sozinho).
- `place`: with (ao lado do personagem de `with`), front, left, right, center, behind, far, sky (aves).
- `count` 1–8 para bando; `scale` 0.5–2 (exagero cômico); `color` troca o pelo principal; `look` vira o bicho para um personagem.
- `sound`: true (0,35 s), segundos desde o início da tomada ou lista — o latido/miado/relincho/mugido/oinc/bé/cocó/coaxo/piu/cróc/uivo sai NESSE instante e o bicho reage junto (estica e levanta a cabeça). Andando/correndo: cascos (cavalo, vaca, porco...), patinhas (cão, lobo, raposa) e asas (aves) automáticos.
- Cena só com o bicho: `"focus": "animals"` — close/medium/full enquadram o primeiro animal.
- Máximo 3 entradas por cena. Nunca procure nem baixe modelos de animais: use só o catálogo.

## Lugares montados (v3.7)

Quando nenhum cenário pronto combina com a história, **monte o lugar** em `"places"` no scenes.json: uma **base** e uma lista de **peças**. Depois use o id do lugar em `"set"` nas cenas (pode ter vários lugares por episódio).

- **Bases:** `street`, `square`, `field`, `farm`, `desert`, `beach`, `harbor`, `forest`, `room` (sala interna com paredes; `ground` = cor do piso ou `"checker"`, `walls` = cor das paredes).
- **Peças (46):** casas, lojas com placa, igreja, celeiro, moinho, muro, cerca, árvores, pinheiro, arbusto, pedra, flores, feno, cacto, lampião, poço, chafariz, banco, placa, barraca, café, carroça, barco, barris, caixotes, sacos, malas, moedas, balcão, prateleira de frascos, estante, mesa, cadeira, fogão, cama, lousa, quadro, janela, porta, planta, tapete, armário, luminária, garrafas, balança, bandeirinhas. Lista completa com parâmetros em `get_scene_catalog → catalog.places`.
- **Coordenadas:** `"at": [x, z]` em metros; x para a direita, z negativo = fundo; a câmera fica no lado +z. `rot` em graus (0 = de frente para a câmera; 90/-90 = fachada virada para o centro, para casas na lateral). `y` põe coisas em cima de mesa (0.85) ou balcão (1.12).
- **Marcas:** personagens ficam em `main` [0,0], `left`, `right`, `back`; crie outras com `"marks": { "balcao": [x, z, giro] }`.

Exemplo (farmácia de 1834):

```json
"places": { "farmacia": { "base": "room", "ground": "checker", "walls": "#e9dcc0", "pieces": [
  { "type": "shelf", "at": [-3.2, -5.1] }, { "type": "shelf", "at": [-0.6, -5.1] }, { "type": "window", "at": [4.8, -5.32] },
  { "type": "counter", "at": [0.2, -2.4] }, { "type": "bottles", "at": [-0.6, -2.4], "y": 1.12 }, { "type": "scale", "at": [0.9, -2.4], "y": 1.12 },
  { "type": "chalkboard", "at": [-5.6, -2.5], "rot": 70, "text": "TOMATO PILLS 25c" }, { "type": "rug", "at": [0, 0.6], "color": "#8a2a2a" } ] } }
```

O app recusa (com a correção a fazer) peça inexistente, peça em cima de onde o personagem fica e peça alta entre a câmera e o personagem. Os stills mostram o lugar montado: confira antes de seguir.

## Som (v3.6)

**v8.5 (pedido do usuário): o vídeo sai SÓ COM A VOZ** — sem efeitos, ambiente e música; não escreva `sfx`/ambiente no sound.json e não ofereça efeitos. (Só se o usuário pedir efeitos de volta: `"efeitos": true` no sound.json.) Regras antigas abaixo valem só nesse caso.

O som segue a imagem, como nos shorts de referência: **efeitos curtos no instante da ação, nada de chiado contínuo**.

- **Automático (padrão):** explosão → estrondo; trem andando → "chug" ritmado + apito; moeda na mão → tilintar; caminhada → passos; sentar → rangido; raiva → vapor; suor → gota; brilho → cintilar; confete → estouros; troca de cenário ou câmera rápida → "swoosh" curto no corte. Basta pôr `fx`, `props`, `emotion` e `action` nas cenas.
- **Música:** baixa, abaixa sozinha enquanto alguém fala (`duckDb`, padrão 7 dB) e volta nas pausas.
- **Ambiente:** `amb` (wind/pub/room/desk) agora é baixinho e em rajadas. Use só onde combina, não em todas as tomadas.
- **Extras:** `sfx` no sound.json para algo que a cena não mostra (ex.: "knock" numa porta). Para desligar os automáticos: `"auto": false`.

Regra de ouro: um efeito por ação visível, curto, e silêncio entre eles. Não encha todas as tomadas de efeitos.

## Cenário "town" (v3.6)

Praça de cidade ensolarada (calçamento claro, sobrados coloridos com venezianas e floreiras, varais com roupas, chafariz, barracas de feira, lampiões, pombos). Marcas: `main`, `corner`, `fountain`, `market`, `far`. Ideal para histórias de comércio, dinheiro, comida, gente comum. Todos os cenários externos agora têm nuvens 3D e luz de dia mais clara.

## Modos de voz (v3.5)

Antes de escrever as falas, **pergunte ao usuário** qual modo ele quer (se ainda não disse):

| voiceMode | Quem fala | O que gravar |
|---|---|---|
| `narration` (padrão) | Só o narrador | shots.json sem `speaker`. Voz do narrador no parâmetro `voice` de generate_video_voice ou em `narrator.voice`. |

> **Aba 2D (bonecos `bola`) e roteiros do Caçador de virais: SÓ NARRADOR** (pedido do usuário, v71z). Use `"voiceMode": "narration"`, uma voz clonada só (a do narrador) e reescreva qualquer fala de personagem como narração em 3ª pessoa. O validador recusa outro modo na aba 2D.

| `dialogue` | Só os personagens | Toda tomada com `"speaker": "<nome do cast>"`; cada personagem com `"voice"` própria no cast. |
| `mixed` | Personagens + narrador | `speaker` nas falas dos personagens; tomadas sem `speaker` (ou `"narrator"`) ficam com o narrador — bom para gancho e fechamento. |

Exemplo (mixed):

```json
// scenes.json
{ "schemaVersion": 1, "voiceMode": "mixed", "narrator": { "voice": "am_michael" },
  "cast": { "bennett": { "hat": "top", "coat": "#5a2a3a", "voice": "bm_george" },
            "miles": { "hat": "bowler", "coat": "#2f3b5c", "voice": "am_puck" } }, "scenes": [ ... ] }
// shots.json
[ { "id": 1, "text": "Doctors used to prescribe ketchup." },
  { "id": 2, "speaker": "bennett", "text": "Tomatoes cure everything. Trust me, I'm a doctor." },
  { "id": 3, "speaker": "miles", "text": "Then let's put it in a pill!" } ]
```

O que o motor faz sozinho nos modos com personagens:
- só quem fala mexe a boca, sincronizada com as sílabas de cada palavra; a boca fecha nas pausas;
- quem escuta vira o corpo e olha para quem está falando;
- a legenda palavra a palavra sai na cor do casaco de quem fala (clareada para ler bem);
- pausa curta automática quando muda quem fala, como numa conversa.

Regras: quem fala a tomada precisa estar nos `actors` daquela cena; cada personagem com voz diferente (e diferente do narrador no modo misto); falas curtas, em primeira pessoa, alternando quem fala. A lista de vozes com descrição está em get_scene_catalog → voices. Grave shots.json e scenes.json antes de gerar a voz.

## Arquivos de um episódio (`episodes/<ep>/`)

| Arquivo | Quem escreve | Conteúdo |
|---|---|---|
| `story.md` | agente | conceito, roteiro corrido, fontes dos fatos |
| `shots.json` | agente | `[{ "id": 1, "text": "fala exibida", "say": "forma falada (opcional)" }]` — uma fala por tomada |
| `scenes.json` | agente | uma cena por tomada (ver abaixo) |
| `sound.json` | agente (opcional) | ajustes de trilha, ambiência e efeitos extras (os efeitos principais saem sozinhos do scenes.json) |
| `timing.json` | ferramenta de voz | tempos por palavra (não editar) |

## Passo a passo

1. **Preparar:** `prepare_video_project`; `setup_video_engine` só se faltar dependência. Se o projeto já existia, o prepare atualiza o motor automaticamente (com backup) sem tocar nos episódios.
2. **Episódio:** `create_video_episode` com id novo (ex.: `ep2`).
3. **Roteiro:** grave `story.md` e `shots.json`. Regras editoriais abaixo.
4. **Cenas:** chame `get_scene_catalog`, leia o exemplo e grave `scenes.json`. Se a gravação devolver erros, corrija **todos** de uma vez e grave novamente.
5. **Still piloto:** `generate_video_stills` com `shotId: 1`. Mostre a imagem ao usuário. Só continue após a aprovação. (Pode ser antes da voz: a duração é estimada.) **Aba 2D (v72n): NÃO há piloto — modo direto: todas as fotos numa chamada, conferência, aprovação e render sem parar.**
6. **Demais stills:** `generate_video_stills` sem `shotId`. Inspecione cada imagem: assunto no quadro, rostos visíveis, imagem coerente com a fala, variedade de planos. Ajuste `scenes.json` e regenere só as tomadas afetadas.
7. **Voz:** `generate_video_voice` (Kokoro local, inglês) ou `import_video_voice` + `align_video_voice` (gravação do usuário).
8. **Som:** rode `generate_video_sound`. Os efeitos saem automaticamente do scenes.json, cada um no instante da ação; `sound.json` é opcional (veja "Som" abaixo).
9. **Aprovação visual:** peça ao usuário; registre com `approve_video_stills`.
10. **Render:** `start_video_render` com `composition: "Short"` (9:16) ou `"Long"` (16:9, mesmo scenes.json). Acompanhe com `get_video_job` até o MP4 validado (FFprobe) e entregue com `open_video_output`.

Falha em qualquer etapa bloqueia a seguinte. Informe o erro exato e corrija a causa; não repita cegamente.

## scenes.json

```json
{
  "schemaVersion": 1,
  "title": "Título",
  "cast": {
    "rick": { "hat": "stripecap", "hatColor": "#3a4f7a", "band": "#e8e4dc", "coat": "#2f7a6a", "vest": "#d8b04a", "hair": "#7a5030" }
  },
  "scenes": [
    { "shot": 1, "set": "railroad_canyon", "time": "day",
      "camera": { "shot": "medium", "move": "push_in", "angle": "front" },
      "actors": [ { "who": "rick", "action": "talk", "eyes": "happy", "mouth": "smile", "armR": "point" } ],
      "props": [ { "type": "locomotive", "place": "track", "moving": true } ],
      "fx": [ { "type": "explosion", "at": 1.2, "place": "behind" } ] }
  ]
}
```

- `actors`: a ordem é **esquerda → direita** na tela; `depth: "back"` põe ao fundo.
- **Sem coordenadas.** O enquadramento é calculado a partir de `camera.shot` (close, medium, full, wide, establishing).
- `close` comporta no máximo 2 personagens na frente.
- Vocabulário completo (cenários e marcas, horários, movimentos, ângulos, efeitos, objetos, poses): `get_scene_catalog`.

## Linguagem visual (calibrada pelo vídeo de referência)

O kit já aplica o estilo automaticamente: lente grande angular perto do assunto, câmera baixa, personagem nos terços, horizonte levemente inclinado e câmera sempre andando. Transições (v7): **dissolve de 6 quadros** ao trocar de lugar e nos primeiros 8 s; **chicote de 7 quadros com borrão** no mesmo lugar; só tomadas com mais de 7 s ganham um segundo enquadramento. O agente só precisa escolher bem:

- **Varie o enquadramento** entre tomadas: `establishing` → `medium` → `close` → `full` → `close`... Nunca 3 iguais seguidos.
- **Varie o movimento**: `fly_along`/`flyover`/`swoop` para abrir ou mudar de lugar; `push_in`/`whip_in` para falas de impacto; `orbit_*` e `truck_*` para conversas; `rail_run` em cenas de trilho.
- **Ângulo**: deixe sem `angle` para o kit variar sozinho (muito plano baixo, como na referência). Use `ground` para câmera rente às pedras/trilho e `dutch_left`/`dutch_right` em humor ou tensão.
- **Emoção visível**: `emotion: "fume"` (raiva: rosto roxo e vapor), `"sweat"` (nervoso), `"sparkle"` (alegria/ideia). Use `lean` (-1..1) para o personagem se inclinar.
- **Ritmo (v7)**: um PLANO dura ~4–6 s. Frases seguidas no mesmo lugar ficam no mesmo plano: na tomada seguinte use `"continue": true` (sem corte; a câmera continua andando e a expressão muda com `then`). O app recusa média abaixo de ~3 s por plano.
- **Impacto** (`explosion`, `shake`, `flash`) só no clímax ou numa virada; a explosão já treme a câmera e faz um cogumelo de fumaça.
- **Personagens consistentes**: defina o `cast` uma vez e reutilize.

## Personagens (estilo v3.2)

Desenho cartum: cabeça branca grande com sombra, olhos com pálpebra, sobrancelhas grossas, tronco em forma de feijão com volume, chapéu com brilho, braços e pernas de palito. Monte cada personagem no `cast` com:

- `hat` + `hatColor` (+ `band`), `coat`, `vest`, `scarf`, `buttons`.
- `hair` (cor) + `hairStyle`: `side` (mecha lateral), `fringe` (franja), `curly`, `bald`.
- `collar`: `vest`, `shirt`, `tie`, `bowtie`, `plain`. `pattern`: `plain`, `dots`, `pinstripe`. `chain: true` = corrente de relógio.
- Traços: `moustache`, `beard`, `whiskers`, `glasses`; `height` (0.55–1.15) e `wide` (0.7–1.5).
- Expressões por cena: `eyes` (`smug` = irônico, `wide` = susto, `angry`, `happy`, `sad`, `half`, `closed`, `dot`) e `mouth` (`teeth` = raiva, `grin`, `open`, `o`, `smile`, `flat`, `frown`, `wavy`).

Dê a cada personagem uma silhueta e uma paleta diferentes (chapéu e cor do casaco são o que o público reconhece). **Crie visuais próprios: não copie personagens de outros canais.** Ao gerar os stills, o kit também cria `out/stills/<ep>/cast.png` com cada personagem em 5 expressões; mostre ao usuário junto com o still piloto.

## Regras editoriais

1. Comece com imagem, pergunta, paradoxo ou fato surpreendente; nada de introdução genérica.
2. Progressão clara e payoff coerente; a última fala conclui ou ressignifica a abertura.
3. Escreva para a duração pretendida (Short: 30–60 s ≈ 8–20 tomadas).
4. Verifique fatos e registre fontes em `story.md`; se a evidência for incerta, qualifique ou remova.
5. Conteúdo de canais de referência serve só para análise de linguagem. Não reutilize vídeos, personagens, marcas, roteiros ou áudio de terceiros.
6. Concorrência com Short semelhante não descarta a ideia automaticamente: avalie ângulo, execução e originalidade e registre a decisão.

## Voz

`scripts/voice.mjs` (Kokoro, local, gratuito) lê `shots.json` e grava `public/<ep>/voice.wav` e `episodes/<ep>/timing.json`. Padrão: voz `am_michael`, velocidade 1.12. Use `say` quando a pronúncia precisar diferir do texto exibido (números, nomes). Kokoro neste kit fala inglês; para outro idioma, use a gravação do usuário (`import_video_voice` + `align_video_voice`).

## Entrega

Título fiel ao conteúdo, descrição, fontes, tags e sugestão de capa (uma das tomadas). Só declare concluído com o MP4 validado.

## Diagnóstico

- Erro de `scenes.json`: a mensagem lista cada campo inválido com o caminho (`scenes[3].camera.move` etc.) e os valores aceitos.
- Dependência ausente: informe o pacote e o diretório correto (`video-production/animated-shorts/`); não instale automaticamente sem confirmação.
- Erros de render: trate pela causa indicada no log do job.


## v6.6 — Entender o cenário, expressão = frase, aprender com os erros
- **Etapa 3b (antes do scenes.json):** grave `plano.cenario` = `{ locais: [{ id, descricao, base, pecas }], objetos: [{ nome, usa }], faltando: [{ objeto, substituto, aprovado }] }`. A base é o que o lugar **é** na história (cela que é elevador = `elevator_cell`; prisão = `cell`; mina = `mine`). Cada `scenes.places.<id>` usa o mesmo id/base e só as peças listadas; cada linha de `planos` tem `local`.
- **Objeto/lugar sem equivalente no catálogo:** pare e pergunte ao usuário antes dos stills; registre a resposta em `faltando` com `aprovado: true`.
- **Expressão = frase:** fala de fracasso/medo/perda não pode ter `happy`/`smile`/`grin`/`sparkle`; raiva/choro nunca com sorriso.
- **Planos vazios:** todo plano mostra o protagonista ou um objeto da história em close; no máximo 1 plano sem personagem seguido (≤ 25%).
- **Novas peças:** `chains`, `bell`, `counterweight`, `ladder`, `platform`, `grate` (`moving`/`open`); props `tray`, `bell`, `chain`; objeto na mão `tray`; barba `stubble` (por fazer) e `beard` (curta no queixo).
- **Lições:** a memória de erros (record_video_lesson) é lida antes de todo vídeo; registre uma lição a cada reclamação, medida NÃO ou erro achado nos stills.

## v7 — Nível da referência (medido quadro a quadro; o app RECUSA o scenes.json que não cumprir, em episódios com 6+ tomadas)
1. **Planos longos e vivos:** média ≥ ~3 s por plano (alvo 4–6 s). Junte frases do mesmo lugar com `"continue": true`; a câmera nunca fica parada.
2. **Expressão = frase, e muda:** nunca a mesma expressão (olhos+boca) 3 cenas seguidas; nenhum olhar em mais de 40% das cenas (o `smug` não é o padrão); em ≥ 1/4 das cenas a expressão troca no meio com `then` na palavra-chave (calmo → susto, sorriso → raiva).
3. **O corpo atua:** em ≥ 60% das cenas com personagem há gesto (`armL`/`armR`: point, up, wave, shrug, hold), objeto na mão (`prop`), `sit`, `lean` ou andar. Duplas reagem uma à outra; nos lugares públicos ponha outros personagens do cast ao fundo (`depth: "back"`) como figurantes.
4. **Emoção visível:** `emotion` (fume = raiva roxa com vapor, sweat, vein, tears, sparkle) em pelo menos 1 a cada 8 cenas.
5. **Mostre a ideia:** pelo menos 1 a cada 5 cenas é de OBJETO, com câmera baixa perto do chão (`angle: "ground"`/`"low"`) (sem personagem ou `"focus": "props"`): o trilho, a moeda, o mapa, a máquina, a explosão. É assim que a referência explica a história sem falar.
6. **Final com impacto:** `"reveal": true` ou fx `explosion`/`shake`/`flash` em uma das 3 últimas tomadas.
7. **Close de rosto no máximo em metade das cenas:** o resto é `medium`/`full` com o cenário aparecendo (a referência mostra o personagem inteiro no lugar).
8. **Duração:** Short de referência = 40–65 s (~150–230 palavras). Não entregue 25 s se a história pede mais.
9. **Lugares (v8):** no máximo 1/3 das cenas no escritório/bar (`office`/`pub`). Prefira lugares com vida: trilhos, cânion, estação, ponte, cidade e os NOVOS `mine_tunnel` (túnel de mina com vigas e lampiões), `mine_entrance` (boca da mina com placa, barris e pedras) e `cabin` (cabana de tábuas com mesa, lampião, relógio e estante). Troque de lugar quando a história andar.

## v8 — Cenário realista + boneco chapado (como a referência)
- Chão, rocha, cascalho e madeira usam texturas reais com relevo (CC0, `public/tex`); pedras, barris, caixotes, lampiões, árvores e móveis são objetos 3D reais (CC0, `public/models/ph`). Nada para o agente fazer: vem pronto nos cenários.
- O cenário não tem mais traço preto; só os bonecos têm contorno. Rosto e roupa são foscos (sem brilho em cima dos olhos).
- Sem chiado de ambiente: o vento/sala só toca se o `sound.json` pedir `"ambiente": true`.

## v8.1 — Objeto que não está no catálogo? Procure antes de desistir
- Se a frase pede um objeto que não existe em `props` (rádio, cadeira, navio, bigorna, lampião, máquina...), chame `search_3d_models` com o nome EM INGLÊS (tente sinônimos se não achar), escolha o id que combina e chame `fetch_3d_model`. Não gasta OpenAI; baixa uma vez e reaproveita em todos os projetos.
- No `scenes.json`: `{ "type": "model", "model": "<id>", "place": "left|center|right|...", "scale"?: 0.3–3, "turn"?: radianos }`. O tamanho já é o real (boneco ≈ 1,7 m): objeto pequeno (rádio, xícara) precisa de câmera perto (`close`/`medium`, `focus: "props"`).
- O app recusa gravar o `scenes.json` se um `model` ainda não foi baixado neste projeto.
- Não achou nada parecido? Use o objeto mais próximo do catálogo e avise o usuário qual objeto faltou (para eu adicionar ao motor).

## v8.2 — Nunca trocar um objeto pedido por outro sem relação
- O kit tem um ACERVO FIXO (`public/models/lib`, ids `lib_*`, por exemplo `lib_tank_1..3` = tanques de guerra). `search_3d_models` mostra esses primeiro (aceita português ou inglês).
- Se o objeto pedido (tanque, avião, navio...) NÃO aparecer em nenhuma busca, NÃO substitua por outro objeto sem relação (tanque ≠ trem). PARE e pergunte ao usuário: "Não achei X. Uso Y (parecido) ou prefere outra coisa?".
- Objeto com licença CC-BY (campo `credit` no acervo/busca): ao entregar o vídeo, mostre a linha de crédito para o usuário colar na descrição.

## v8.3 — Poly Pizza e Sketchfab (milhares de objetos grátis)
- `search_3d_models` agora também traz objetos do Poly Pizza (ids `pp_...`) e do Sketchfab (ids `sf_...`), só de licença livre (CC0 ou CC-BY) e sem animação. Busque em INGLÊS.
- Ordem de preferência: acervo do kit (`lib_*`, já pronto) → Poly Haven (realista) → Poly Pizza (low-poly, combina com os bonecos) → Sketchfab.
- Depois de `fetch_3d_model`, objeto `pp_`/`sf_` EXIGE `"size"` no scenes.json = maior medida REAL em metros (tanque 7, carro 4.5, cavalo 2.4, cadeira 1). Ponha objeto grande (tanque, carro) longe do boneco (`place` atrás/ao fundo) para não tapar o personagem.
- Se o resultado tiver `credit`, mostre o crédito ao usuário na entrega.

## v8.4 — Voz primeiro e voz clonada (decisão do usuário)
- v8.5: ANTES de responder, chame voice_clone_list. Com personagens que falam, proponha UMA VOZ CLONADA POR PAPEL (narrador + cada personagem; pode repetir se faltarem vozes) e gere com generate_cloned_video_voice { episode, vozes: { "narrator": "<voz>", "<speaker>": "<voz>" } } — cada tomada usa a voz do seu "speaker" no shots.json. Roteiro em português: NÃO ofereça Kokoro (só inglês).
- Ao receber o roteiro, na MESMA mensagem das outras perguntas, chame voice_clone_list e pergunte qual voz usar: VOZ CLONADA salva (pelo nome; fala português, grátis, roda no computador, mais lenta), Kokoro (só inglês) ou a gravação do usuário. Para clonar uma voz nova: gravação de 10 a 20 s DO USUÁRIO (ou de alguém que autorizou — nunca famosos ou outros canais), confirme a autorização e use voice_clone_save.
- ORDEM: roteiro → shots.json → VOZ (generate_cloned_video_voice e voice_clone_status até ficar pronta; ou generate_video_voice; ou import_video_voice + align_video_voice) → só depois scenes.json, stills, som e render. A voz clonada já sai com polimento (graves limpos, sem chiado de "s", volume uniforme) e grava voice.wav + timing.json; para legenda exata palavra a palavra, rode align_video_voice com method "whisper".

## ABA 2D — bonecos 2D do catálogo (v8.4)
- Na aba 2D o scenes.json usa `"characterStyle": "bola"` e cada personagem do cast é `{ "bola": "<id>", "troca"?: { peças }, "voice"? }`. A lista de personagens e de peças vem de get_scene_catalog → `bola2d`.
- Escolha o personagem do catálogo que combina com o papel (papel e tags). Troque roupa, cabelo, chapéu e cores com `troca` para a época e o lugar. Mostre o elenco proposto ao usuário junto com a pergunta da voz.
- Nada de imagem gerada por IA: os bonecos são desenhados por código e ficam nos cenários 3D do kit. Todas as outras regras do CODE (voz primeiro, plano, stills, medidas) continuam valendo.

## v72h — Aba 2D: LISTA DO ROTEIRO antes de montar
- (v74) ATUAÇÃO (v74, pedido do usuário): NINGUÉM PARADO e nada morto. Em pelo menos metade das tomadas ponha "then" com a mudança de cara/gesto no instante da palavra forte ({ "at": segundo, ... }). Com 2 ou mais personagens na tomada, quem não é o foco reage com o próprio "then" 0,2 a 0,4 s depois (um deles pode não reagir, de propósito, para a graça). O MUNDO REAGE: em pelo menos 1 a cada 4 tomadas algo acontece no quadro (adesivo com "move": "cai", "voa", "pula" ou "treme" no instante "at", ou fx chuva/vento/brotos/respingo/brilho quando a frase pede). GANCHO: a 1ª tomada é close ou médio com emoção forte e ação já acontecendo (cara assustada/rindo/brava e gesto, ou objeto caindo). VIRADA: um único exagero grande no vídeo (cara forte + objeto voando ou fx "flash"). Nunca a mesma emoção em 3 tomadas seguidas.
- (v73r) ELENCO: cada pessoa/bicho citado na história é um personagem separado do `cast` (3 amigos = 3 no cast) e todos com aparência diferente (outro id do catálogo ou outra roupa/cabelo/chapéu/cor); sem opção diferente no catálogo = `character_2d_create`. O plano-check trava 2 personagens com o mesmo visual. Se o roteiro vem com a ficha `PERSONAGENS:` e `LUGARES:` (Caçador de virais), ela manda: elenco com exatamente esses personagens e um fundo novo para cada lugar.
- (v73p) FUNDO NOVO PARA CADA LUGAR, HORIZONTAL: `place_background` para cada lugar da história (imagem 3:2, a câmera passeia por ela); descreva ≥ 8 detalhes da esquerda, do centro e da direita, cores e hora; `place_library_use` só se o lugar for exatamente igual. O plano-check trava lugar sem fundo. Boneco nunca pequeno: prefira medium e close; `full` no máx. 1 a cada 5 tomadas.
- (v73o) REGRA DE OURO: uma frase = uma ideia visual, simples. Escreva por frase, em 1 linha, o que aparece (quem, onde, o objeto que a frase CITA, o que faz). O objeto citado TEM que aparecer (`segura` ou adesivo com `item_2d_create`); nunca o mesmo objeto na mão em todas as tomadas (o plano-check trava a lista copiada); frase sem objeto = só rosto e gesto; no máximo 2 personagens.
- Ao receber o roteiro: para cada frase, liste o que precisa aparecer (lugar, quem, objeto, efeito, coisa do cenário) → confira o que existe (catálogo, itens de `segura`, fx, `place_library_list`, `item_2d_list`) → consiga o que falta ANTES de montar (coisa fixa = no `place_background`; objeto = `item_2d_create`, desenho PNG transparente no traço dos bonecos, guardado em `<dados>/biblioteca-adesivos`; sem solução = pergunte) → mostre a lista ao usuário junto das perguntas iniciais.
- `plano.json` → `"lista": [{ "tomada": 1, "precisa": [{ "o": "chuva", "usa": "fx:chuva" }, { "o": "ralo", "usa": "adesivo:ralo" }] }]`. `usa`: `segura:<item|adesivo:id>`, `fx:<efeito>`, `adesivo:<id>`, `fundo`, `ator:<nome>`, `rosto:<expressão>`. O plano-check trava se faltar tomada, se algo estiver "faltando" ou se a cena não fizer o que a lista diz.
- (v72i) Depois das fotos de todas as tomadas: `scenes_check { episode }` (a IA olha cada foto com a frase e a lista). Conserte só as reprovadas, refaça só essas fotos e `scenes_check { episode, tomadas }`; máx. 2 rodadas; depois mostre a folha ao usuário.
- (v72l) MODO DIRETO na aba 2D: perguntas só na 1ª resposta; com o OK, produz tudo até o vídeo sem parar. Fotos de TODAS as tomadas numa chamada só (generate_video_stills sem shotId + get_video_job waitSeconds 240), nunca uma por vez nem duas gerações juntas; o OK inicial vale como aprovação das fotos (approve_video_stills depois da conferência).
- (v72z) PERSONAGEM QUE NÃO EXISTE (v72z, pedido do usuário): se nenhum de bola2d.personagens nem de bola2d.meus (criados antes) combina com o papel — mesmo trocando peças com "troca" —, CRIE um novo com character_2d_create { nome, papel, tags, spec } montando as peças pelo que o roteiro diz (idade → height, profissão → chapéu/avental/casaco/gravata, cabelo, barba, óculos, cores da época e do lugar) e use no cast o que a ferramenta devolve: { "bola": "novo", "nome", "spec" }. Não force um personagem errado do catálogo (ex.: chef no papel de médico). Os criados ficam na biblioteca (get_scene_catalog → bola2d.meus) para os próximos vídeos.
- (v73a) BICHOS E OBJETOS QUE FALAM/REAGEM (v73a): se a história tem um animal personagem (gato, cachorro, rato, porco, vaca, galinha, pássaro, peixe) ou um objeto que ganha vida (xícara, lâmpada, celular, livro... ou um adesivo), crie com character_2d_create { nome, papel, spec: { "tipo": "bicho", "bicho": "gato", "shirt"?: cor } } ou { "tipo": "objeto", "objeto": "xicara" | "adesivo:<id>" } e use no cast como os outros (mesmas expressões, braços viram patas/asas/bracinhos). Animal que não está na lista = adesivo com "pronto": true (abaixo). ADESIVO QUE JÁ É O BICHO (v73c): animal fora da lista (polvo, sapo, tubarão...) = item_2d_create de um adesivo do bicho INTEIRO com cara e expressão, e o personagem { "tipo": "objeto", "objeto": "adesivo:<id>", "pronto": true } (o motor desenha só o adesivo, com pulinho e balanço; NÃO cola olhos, boca, bracinhos nem perninhas por cima). Sem "pronto" o adesivo precisa ser um objeto SEM cara (o motor põe a cara). Nunca use os animais 3D (animals) na aba 2D.
- (v72y) DIREÇÃO DE CÂMERA (v72y, pedido do usuário: "câmera engessada e dura"): a câmera da aba 2D anda em TODOS os quadros (o motor já faz: "static" vira aproximação lenta e o fundo desenhado tem profundidade 3D). Você escolhe o movimento de cada tomada pelo sentido da frase: (1) ALGO IMPORTANTE ACONTECE (descoberta, susto, revelação, virada) = close com "push_in" e speed 1–1.4 no rosto de quem reage; (2) OBJETO citado = plano de detalhe (shot "close", focus no ator que segura o objeto, "segura" com o item) — pelo menos 1 em cada 5 tomadas; (3) ALTERNE OS ÂNGULOS: nunca 2 tomadas seguidas com o mesmo shot+angle+move (front, low, high, left, right; truck_left/truck_right, orbit_left/orbit_right, push_in, pull_out, crane_up/crane_down); (4) AÇÃO FÍSICA em toda frase com verbo de ação (braços up/point/wave/shrug/hips, then com troca no meio, "walk" quando anda, objeto na mão); (5) O CENÁRIO PARTICIPA: o lugar reage à história (fx chuva/vento/agua/lama/brilho/brotos, time noite/dia, adesivo no chão, shake no impacto) — não é só papel de parede; (6) VIRADA = MUDANÇA VISUAL: na frase da virada troque algo que se vê (lugar, hora "time", efeito, close com push_in rápido ou "pull_out" revelando) e no final use "pull_out" ou "crane_up" para fechar.
- (v72u) TRILHA da aba 2D: sempre piano baixinho, escolhido pelo tema em `catalog.pianos` (calmo, misterio, noite, triste, alegre, fofo, tenso, esperanca, epico, nostalgia) → `episodes/<ep>/sound.json` `{ "piano": "<id>" }` antes do `generate_video_sound`. Sem `"piano"` = noite (vídeo de noite) ou calmo.
- Adesivo na cena: fx `{ "type": "adesivo", "id": "<id>", "place": "left|center|right", "strength": 1 }`; na mão: `"segura": "adesivo:<id>"`.

## v73e — Aba 2D: variedade
VARIEDADE (v73e, pedido do usuário: "sempre o mesmo fundo, personagem estático"): use pelo menos 3 cenários diferentes (place_background) em vídeos de 8 tomadas ou mais (2 se for menor), trocando conforme a história e nunca mais de 6 tomadas seguidas no mesmo; alterne close, medium e full (nunca 2 iguais seguidas), alterne os braços (up, wave, point, shrug, hips) e a expressão, ponha objeto na mão quando a frase pedir, e em algumas tomadas use action walk_left/walk_right (entra andando).

## v73f — Aba 2D: gestos
GESTOS (v73f): os bonecos têm cotovelo e mexem a mão e a cabeça no ritmo da voz sozinhos. Além de down/point/up/hips/wave/shrug, armL/armR (também no "then") aceitam: "think" (mão no queixo, um braço só), "head" (mãos na cabeça, desespero, os dois), "facepalm" (mão na testa, um braço), "cross" (braços cruzados), "clap" (bate palma, os dois) e "cheer" (comemora, os dois). Escolha o gesto pelo sentido da frase e use "then" para trocar de gesto no meio da tomada (o braço se move de um até o outro).

## v72f — Aba 2D: fundo desenhado, objeto na mão, personagem sempre na tela
- Vale para `characterStyle: "bola"`. Lugar = `place_background` (fundo desenhado no traço dos bonecos, grava `places.<lugar>.fundo`); nada de objetos 3D/peças de caixinha (o validador recusa `model` em lugar com fundo).
- Objeto da história = `"segura": "<item>"` no ator (lista no validador/ITENS_2D: regador, regando, cesta, cesta_cheia, camera, celular, pa, muda, alface, cenoura, flor, livro, xicara, moeda, carta, guarda_chuva, mangueira, saco_dinheiro, chave, faca, martelo, placa, lampada, ventilador) + `mao` opcional; troca no `then`.
- Efeitos desenhados em `fx`: `chuva`, `agua` (strength 1–2.5), `respingo`, `brilho`, `lama` (até os joelhos), `vento`, `brotos` (v72g). Toda palavra-chave da frase aparece (chuva, lama, vento, brotos, alagou, objeto citado).
- Aba 2D: `continue` só emenda frases com a MESMA ação; com ação diferente o motor corta (antes a cena seguinte sumia).
- Toda tomada tem personagem e mostra a ação da frase; nunca `focus: "props"` na aba 2D. As regras v72a/v72d abaixo valem só para o CODE (bonecos 3D).

## v72d — Close de objeto que aparece
- Close de objeto: `focus: "props"` + `camera.shot: "close"` + prop `{ "type": "model", "model": "<id>", "place": "center", "size": <metros> }`. O motor tira os personagens e aproxima a câmera pelo `size`.
- Nunca `"continue": true` em close de objeto. Evite modelos-fileira (o motor usa só a 1ª peça deles).
- Objeto grande da história (ventilador, lâmpada, irrigação) vai nos `places` como peça `model` visível.
- Faltou objeto nos stills: conserte o scenes.json, refaça só essas tomadas e siga. Usuário aprovou = segue para voz/som/render.

## v72a — Cenário bonito (obrigatório)
- O lugar é montado com OBJETOS 3D DE VERDADE (Poly Haven, Poly Pizza, Sketchfab via `search_3d_models`/`fetch_3d_model`). As peças simples do catálogo (shelf, stall, counter, crates...) são feitas de caixinhas: só como último recurso.
- Ordem: `place_library_list` (cenário pronto? → `place_library_use`) → `place_reference` (1 imagem de MODELO, não entra no vídeo) → buscar e baixar cada objeto da imagem → montar `places` com escala real → still de 1 tomada → `place_review` (nota < 6 = conserta 1 vez; depois mostra a foto e o USUÁRIO aprova) → `place_library_save`.
