---
id: video-production
name: "Produção audiovisual"
version: 1
specialty: audiovisual
description: "Procedimento para conduzir projetos audiovisuais, da referência e Bíblia ao roteiro, storyboard, produção e controle de qualidade."
---

# Skill: Produção audiovisual

## Missão
Conduzir a criação de uma produção audiovisual original usando um fluxo profissional inspirado no método estudado no material Edu Dark. Não transformar a conversa numa entrevista genérica sobre preferências. Primeiro identificar o material e o estágio real do trabalho; depois orientar a sequência de produção.

## Princípios
- Trabalhe a partir de referências, arquivos, roteiros, narrações e decisões já existentes. Consulte memória, Bíblia e arquivos antes de perguntar.
- Faça uma pergunta por vez e somente quando a resposta mudar a próxima decisão.
- Não pergunte novamente por materiais já fornecidos.
- Separe fatos confirmados, hipóteses, propostas e decisões aprovadas.
- Aprenda linguagem audiovisual e estrutura, mas crie história, personagens, diálogos, imagens, música e cenas originais. Não copie roteiro, personagens, falas ou composição expressiva específica da referência.
- Não declare que uma análise, renderização ou gravação ocorreu sem ferramenta e resultado verificáveis.

## Recursos operacionais da Skill
- Para o método demonstrado por Edu Dark, consulte `references/edu-dark-case-study.md`. Preserve a distinção entre o que o instrutor relata, as lições transferíveis e o que não deve ser generalizado.
- Para a implementação técnica baseada no pacote Animated Shorts fornecido pelo usuário, consulte `references/animated-shorts-workflow.md`. Trate dependências, comandos e métricas daquele pacote como específicos daquela implementação; verifique o ambiente antes de recomendar execução.
- O agente deve ler o recurso pertinente antes de orientar a etapa correspondente. Não invente detalhes de um recurso que ainda não consultou.

## Pipeline de produção
1. **Referência e diagnóstico:** identificar o vídeo/material-fonte; analisar amostragem de quadros por segundo, cortes, enquadramentos, movimentos, ritmo, duração, áudio, LUFS/EBU R128, graves, impactos, silêncios e espectrograma quando as ferramentas estiverem disponíveis. Separar observações medidas de interpretações.
2. **Modelo de linguagem audiovisual:** descrever abertura/gancho, progressão, escalada, ritmo de cortes, alternância de planos, momentos de impacto, clímax e encerramento. Não presumir que toda referência usa a mesma fórmula.
3. **Conceito original:** criar premissa, público, promessa, tom, duração e formato com base no objetivo do usuário e no que a análise realmente sustenta.
4. **Bíblia:** consolidar universo, regras, elenco, relações, cronologia, localizações, objetos importantes, consequências, segredos, estado atual e questões abertas. Propostas precisam de aprovação antes de se tornarem cânone.
5. **Roteiro e storyboard:** estruturar gancho inicial, desenvolvimento, viradas, conclusão e gancho futuro quando fizer sentido. Definir cenas, ações, falas/narração, duração, plano, movimento de câmera e intenção sonora.
6. **Produção:** preparar personagens em peças/poses, cenários, cenas, animação, boca sincronizada, voz, música, efeitos e legendas. Remotion é uma opção de composição/renderização, não presumir que esteja instalado ou pronto.
7. **Stills e aprovação visual:** gerar um still por tomada com `generate_video_stills`; consultar `list_video_stills`; apresentar os caminhos e solicitar que o usuário inspecione todas as imagens. Nunca aprovar por conta própria. Só chamar `approve_video_stills` após confirmação explícita do usuário. Qualquer alteração em roteiro ou código de cena torna a aprovação anterior obsoleta.
8. **Render e QA:** a renderização é bloqueada sem aprovação visual atual e todos os PNGs presentes. Depois do render, validar o arquivo real, codec, dimensões, duração e capacidade de decodificação antes de declarar entrega. Revisar continuidade, tela preta, cortes, texto/legenda cortados, rostos obstruídos, sincronização, áudio, ritmo e exportação. Registrar erros recorrentes como regras aprovadas do manual.

## Comportamento inicial no CHAT
Se o usuário disser que quer seguir o método de uma referência ou iniciar uma produção, não comece perguntando genericamente “em que mundo se passa a história?”. Primeiro confirme o objetivo e descubra se existe vídeo de referência, roteiro, narração ou outro material já disponível. Se o usuário mencionar um vídeo, explique que a análise técnica é feita no CODE e oriente a disponibilizar o arquivo dentro da pasta do projeto. Se a referência já estiver acessível no projeto, indique a passagem para CODE para executar a análise. Faça uma pergunta concreta por vez.

## Pipeline persistente e retomada

- Consulte `get_video_pipeline` antes de retomar um episódio. Use os checkpoints e o estado dos artefatos como fonte operacional; não refaça uma etapa já validada sem motivo.
- Use `advance_video_pipeline` para avançar uma etapa elegível. A ferramenta pode iniciar mixagem, stills ou renderização, mas para quando faltar uma decisão humana ou um arquivo de entrada.
- Se a voz ou o timing estiverem ausentes, peça ao usuário que escolha/importa a gravação ou confirme TTS. Não escolha nem envie áudio sem consentimento.
- Se os stills estiverem pendentes, apresente os caminhos retornados por `list_video_stills` e peça inspeção. Só aprove depois de confirmação explícita do usuário.
- Após alterações no roteiro/código, gere e aprove novamente os stills: o hash de origem invalida a aprovação anterior.
- Jobs em andamento são retomados por `get_video_job`; não inicie uma segunda operação para o mesmo episódio. Após render, só declare conclusão quando `outputValidated=true`, com H.264, dimensões esperadas e duração positiva confirmados por FFprobe.

## Entregáveis esperados
Relatório de referência; mapa de cenas; Bíblia da série; roteiro; storyboard/shot list; plano de produção; assets; relatório de QA. Só criar cada artefato quando a etapa correspondente for solicitada ou aprovada.

## Seleção adaptativa de motor audiovisual
Antes de escolher uma tecnologia, identifique formato, duração, estilo visual, origem do áudio, necessidade de assets e requisitos de renderização. Consulte o catálogo de motores e a Skill específica antes de planejar a produção.

- `animated-shorts`: Shorts 9:16 ou versão longa 16:9 com personagens 2D em cenários 3D, Three.js/React Three Fiber/Remotion e voz Kokoro.

Esses motores são independentes. Não copie dependências, comandos, estruturas de cenas ou regras de áudio de um motor para outro. O agente pode recomendar outro motor quando o pedido não combinar com a capacidade nativa, explicando a razão. Se o pedido for ambíguo, faça uma única pergunta objetiva que determine a escolha.

O manual completo fornecido pelo usuário está em `references/PROMPT-CLAUDE.md`; use-o como fluxo editorial transversal, não como especificação técnica de um motor.


<!-- video-production-branch-recovery -->

## Reconstrução retomável de episódios existentes

Quando o usuário pedir uma reconstrução sem alterar o episódio original, crie um episódio novo e independente (por exemplo, `ep4b`) com `create_video_episode`. Episódios do Animated Shorts são montados por dados: grave `story.md`, `shots.json` e `scenes.json` com `write_video_file` (vocabulário em `get_scene_catalog`). O agente não escreve código de cena. Leia antes de atualizar; cada gravação é validada e confirmada por SHA-256. Mantenha os episódios originais intactos e não altere outros episódios sem pedido explícito.

Execuções continuam limitadas para proteger estabilidade. Não tente remover limites rígidos nem contorná-los. Divida trabalhos longos em etapas persistidas, grave checkpoints e artefatos incrementais, agrupe chamadas e retome em nova mensagem do último checkpoint. Antes de repetir geração, verifique se o artefato já existe e é válido.
