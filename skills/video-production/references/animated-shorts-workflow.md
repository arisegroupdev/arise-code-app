# Referência técnica — Animated Shorts Skill fornecida pelo usuário

## Proveniência

Síntese operacional da Skill `animated-shorts` fornecida pelo usuário no pacote “Claude Animated Shorts - FREE Skill + Prompts”. As instruções abaixo pertencem àquela implementação e não são requisitos universais de produção audiovisual.

## Arquitetura demonstrada

- Mundos 3D com personagens 2D desenhados/cut-out.
- Three.js para a cena e Remotion para composição/renderização.
- Kokoro local para voz.
- Música e efeitos sonoros produzidos por scripts.
- Legendas sincronizadas com a voz.
- Episódios separados em diretórios de dados e código-fonte.

Não presumir que essas dependências estejam instaladas no projeto atual. Antes de propor execução, inspecionar o ambiente e validar dependências.

## Fluxo descrito pela Skill

1. **Medir referências:** baixar vídeos apenas para estudo, usar `scripts/measure.py`, gerar folhas de contato e consultar `numbers.json`. Inspecionar visualmente as folhas; não substituir inspeção por métricas.
2. **Registrar estilo:** criar documento de estilo com medidas observáveis (ritmo, câmera, luz, cor, contorno, personagens, profundidade, legendas e voz).
3. **Validar estilo:** criar uma imagem estática de teste e comparar lado a lado com a referência antes de produzir o episódio completo.
4. **Pesquisar ideias:** propor ideias verdadeiras e visuais; pesquisar concorrência e verificar se a história já foi explorada. A regra de descartar ideias com Short acima de um milhão de visualizações é uma regra daquele workflow, não regra universal; confirmar se o usuário quer adotá-la.
5. **Escrever roteiro:** usar gancho, progressão, virada, payoff e twist quando adequados ao formato; verificar fatos e registrar fontes. A contagem de palavras deve ser calculada a partir do ritmo e duração medidos, não copiada cegamente de um canal de exemplo.
6. **Sincronizar voz:** gerar voz e timing, ouvir o resultado e corrigir pronúncia antes da animação.
7. **Construir cenas:** separar cenários, elenco e planos; especificar posição, câmera, foco e ação por plano.
8. **Revisar stills:** gerar imagens estáticas dos planos e conferir enquadramento, oclusão, câmera atravessando objetos, correspondência entre fala e imagem, iluminação e legibilidade.
9. **Som e render:** planejar ambiência e efeitos por plano, produzir áudio e só então renderizar a composição final.
10. **Empacotar:** preparar título, descrição, tags e capa; usar material original e respeitar direitos autorais.

## Métricas de estilo — uso correto

O arquivo de estilo `ricks-clips.md` contém medidas de um canal específico e de uma amostra específica. Seus números (por exemplo, duração mediana de plano, cortes por minuto, palavras por segundo, paleta e posição de legenda) são apenas referência daquele canal. Não aplicá-los a outro canal sem medir a nova referência.

## Regras de segurança e integridade

- Vídeos baixados de terceiros servem apenas para análise; não reutilizar seus frames, áudio ou identidade.
- Não copiar roteiro, personagens, cenas ou branding.
- Não executar scripts da Skill sem revisão e aprovação explícita do usuário.
- Conferir dependências, comandos e caminhos antes de propor execução.
- Não afirmar que ouviu áudio ou assistiu ao render se isso não foi realmente verificado.
