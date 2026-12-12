# Estudo de caso — método demonstrado por Edu Dark

## Proveniência e limites

Fonte: transcrição fornecida pelo usuário do vídeo **“Como Criar Curtas de Animação Virais Usando o Claude (Fluxo Completo)”**.

Este documento registra o fluxo que o instrutor descreve e demonstra. Os números de visualizações, seguidores, monetização e ganhos são alegações apresentadas pelo próprio instrutor no vídeo; não são validação independente nem promessa de resultado. O caso é uma referência metodológica, não uma fórmula universal.

## 1. Estudar a referência antes de produzir

O instrutor não recomenda pedir apenas “assista e faça igual”. O procedimento descrito é baixar a referência para estudo, extrair aproximadamente um quadro por segundo, contar cortes e medir características de áudio — volume, graves e silêncios — e devolver uma tabela comparando a referência com a versão produzida.

A comparação deve orientar mudanças concretas. No exemplo narrado, a análise apontou diferenças no número de cortes, movimento de câmera, presença do protagonista, nível da música, silêncio antes de revelações e uso de graves apenas nos impactos. Esses pontos são observações daquele exemplo, não parâmetros obrigatórios para todos os vídeos.

## 2. Criar uma história original e uma série consistente

O exemplo apresentado é uma série vertical narrada em segunda pessoa, com um episódio por dia e uma escolha ao final para o público influenciar o episódio seguinte. O instrutor contrasta a referência narrativa com uma premissa original (atacadão durante um apocalipse zumbi), preservando a mecânica de participação sem copiar a história.

Quando há continuidade e decisões do público, manter uma Bíblia da série com:
- linha do tempo de cada episódio/dia;
- localização e estado de cada personagem;
- objetos, portas, travas e outros elementos cuja condição persiste;
- regras estabelecidas em cada episódio;
- consequências das escolhas do público.

Antes de escrever um episódio novo, consultar a Bíblia e os episódios anteriores e procurar furos de continuidade. Não contradizer uma posição, objeto, regra ou consequência já estabelecida sem explicar a mudança.

## 3. Produção técnica e divisão do trabalho

Na demonstração, personagens são construídos como peças (cabeça, braços, pernas) e animados por código; cenários, poses e movimentos de câmera também são produzidos no pipeline. A narração principal e vozes de personagens são tratadas separadamente. O instrutor divide um episódio em duas metades e atribui cada metade a um agente, restringindo os arquivos de cada agente para evitar que um sobrescreva o trabalho do outro.

Aplicação operacional: antes de dividir trabalho entre agentes, definir limites explícitos de arquivos, interfaces e entregáveis. Evitar que dois agentes editem o mesmo arquivo simultaneamente. A tecnologia específica mostrada no vídeo (Rimoxon) é uma ferramenta citada pelo instrutor; não presumir que esteja instalada ou disponível no ARISE CODE.

## 4. Desenho de som

O instrutor descreve sons de objetos e ações em cada cena (passos, lanterna, corrente, porta rangendo), mantendo-os discretos, mas presentes. No exemplo, música contínua e graves permanentes foram tratados como problemas; silêncio antes de revelações e graves reservados a impactos foram incorporados às regras de revisão.

Essas decisões devem ser medidas e avaliadas em relação à referência e à intenção dramática. Não aplicar silêncio ou impacto grave mecanicamente em toda cena.

## 5. Controle de qualidade antes da entrega

Antes de mostrar o resultado, o processo demonstrado extrai quadros em intervalos regulares, monta uma folha de contato e procura:
- tela preta;
- legendas cortadas;
- rosto de personagem coberto;
- personagem pequeno ou distante demais;
- protagonista ausente quando a cena exige sua presença;
- continuidade quebrada (personagem em local impossível, porta trancada que aparece aberta);
- cortes secos excessivos ou ritmo incompatível com a referência;
- música e graves sem contraste dramático.

Cada defeito recorrente identificado deve virar uma regra explícita do manual/Skill, para evitar repetição. Corrigir, gerar nova amostra e revisar novamente antes do render/entrega final.

## 6. Lições que podem ser transferidas

1. Medir a referência e comparar com o próprio resultado; não depender de impressão vaga.
2. Criar uma obra original, reaproveitando princípios gerais e não elementos expressivos específicos.
3. Manter uma Bíblia de continuidade e consultá-la antes de cada episódio.
4. Separar trabalho paralelo por arquivos e entregáveis claramente delimitados.
5. Projetar o áudio por cena, incluindo pausas e contraste dinâmico.
6. Fazer QA visual com folhas de contato antes da entrega.
7. Transformar erros observados em regras permanentes e verificáveis.

## 7. O que não se deve inferir

- Os resultados de audiência e monetização relatados não garantem desempenho futuro.
- O exemplo de série interativa não significa que todo canal deva usar votação ou narrativa em segunda pessoa.
- O número de cortes, duração de planos, uso de silêncio e graves do exemplo não são metas universais.
- A ferramenta de produção citada no vídeo não deve ser tratada como dependência do ARISE CODE sem verificação técnica separada.
