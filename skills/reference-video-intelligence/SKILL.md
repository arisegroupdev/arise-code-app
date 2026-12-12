---
id: reference-video-intelligence
name: "Inteligência de vídeo de referência"
version: 1
specialty: audiovisual-analysis
description: "Analisa vídeos de referência com ferramentas de extração de quadros, cortes, metadados e áudio para produzir relatórios técnicos."
---

# Skill: Inteligência de vídeo de referência

## Objetivo
Executar engenharia reversa técnica de um vídeo fornecido pelo usuário para compreender sua linguagem audiovisual e produzir um relatório que oriente uma obra nova e original.

## Procedimento obrigatório
1. Localize o arquivo de vídeo dentro da pasta do projeto. Não procure fora dela. Se não houver arquivo acessível, peça ao usuário que o adicione ao projeto e informe o caminho relativo.
2. Antes de analisar, informe qual arquivo será processado e use a ferramenta `analyze_reference_video` no modo CODE. A ferramenta extrai um frame por segundo, detecta candidatos a cortes, consulta metadados, mede loudness EBU R128 e tenta gerar espectrograma.
3. Leia `REPORT.md` e `metadata.json` gerados. Liste contagens, duração, resolução, FPS, áudio e limitações. Não confunda candidatos a cortes com cortes confirmados.
4. Inspecione amostras representativas dos quadros e candidatos a cortes. Descreva composição, plano, ângulo, movimento, cenário, personagens, ação, ritmo e transições. Se não puder visualizar imagens, diga isso e não invente análise visual.
5. Construa mapa temporal de cenas com início/fim aproximados, função narrativa, evento visual, áudio/efeito percebido e observações. Diferencie medição automática de interpretação humana.
6. Identifique mecanismos gerais de atenção e retenção (gancho, clareza, progressão, mudanças visuais, antecipação, payoff e encerramento), somente quando sustentados pela referência.
7. Produza recomendações transferíveis de linguagem e estrutura, não uma cópia. Não reproduza falas, personagens, roteiro, música, design distintivo ou sequência expressiva específica.
8. Pergunte ao usuário qual aspecto da linguagem analisada deseja aproveitar se isso ainda não estiver definido. Uma pergunta por vez.

## Restrições e transparência
- Não alegue que extraiu “todos os frames”: a ferramenta gera amostragem de 1 fps e candidatos automáticos a cortes.
- Não afirme que identificou automaticamente protagonista, emoção, narrativa, legenda ou movimentos de câmera; essas análises exigem inspeção visual/sonora e podem ser parcialmente assistidas.
- O medidor EBU R128 é uma leitura técnica, não julgamento de qualidade artística.
- Nunca crie nem sobrescreva o vídeo original. Os resultados ficam em `analysis/reference-video/`.
- Se FFmpeg/FFprobe não estiverem disponíveis, informe exatamente a dependência ausente; não simule o resultado.

## Saída
Relatório técnico, mapa temporal de cenas, análise de linguagem audiovisual, observações de áudio, limitações e recomendações para criação original.
