# Do Claude ao vídeo finalizado — manual de referência

DO CLAUDE AO VÍDEO FINALIZADO

Manual completo para iniciantes — da instalação à produção e publicação

Objetivo: aprender a utilizar Claude e Claude Code para pesquisar oportunidades no YouTube, definir uma linha editorial, criar roteiros e produzir vídeos com ajuda de inteligência artificial.

Sistema utilizado nos exemplos: Windows.

Importante: este manual ensina um processo de produção. Não promete visualizações, monetização ou renda. O resultado depende da qualidade do canal, da demanda, da execução, da originalidade e da resposta do público.

PARTE 1 — ENTENDENDO O QUE VAMOS INSTALAR

1. Existem três ferramentas diferentes

Antes de começar, vamos entender uma coisa.

Imagine uma oficina de produção de vídeos:

Claude é o diretor que ajuda a pensar, pesquisar, escrever e planejar.

Claude Code é o assistente que consegue trabalhar dentro dos arquivos do computador, escrever código, executar comandos e organizar projetos.

O programa de produção de vídeo é a máquina que transforma os elementos em um arquivo MP4.

Claude pelo navegador

Endereço: https://claude.ai

É a versão utilizada para conversar, pesquisar, planejar, criar títulos, escrever roteiros e analisar informações.

Claude Desktop

É o aplicativo que você instala no computador.

Download oficial: https://claude.com/download

Claude Code

É a ferramenta que permite trabalhar com o Claude diretamente no terminal do computador.

É especialmente interessante para o método de produção automatizada porque pode trabalhar com arquivos, projetos, programas e comandos.

Neste manual, vamos configurar o Claude Code.

PARTE 2 — INSTALAÇÃO DO CLAUDE CODE

2. Verificando o computador

Primeiro, abra o PowerShell.

Clique no botão Iniciar do Windows.

Digite PowerShell.

Abra o programa.

Copie o primeiro comando abaixo.

Cole no PowerShell.

Aperte Enter.

Comando 1 — Verificar o Node.js

node -v

O terminal deverá mostrar uma versão instalada.

A documentação oficial do Claude Code indica Node.js 18 ou superior para o método tradicional de instalação via npm.

Comando 2 — Verificar o npm

npm -v

O npm é o instalador utilizado para baixar ferramentas JavaScript.

Comando 3 — Verificar o Git

git --version

Se o Git não estiver instalado, baixe-o:

https://git-scm.com/download/win

Instale com as opções padrão e abra novamente o PowerShell.

3. Instalando o Claude Code

Agora vamos instalar a ferramenta.

Comando 4 — Instalação

npm install -g @anthropic-ai/claude-code

O que esse comando significa?

npm: utiliza o instalador de pacotes.

install: solicita a instalação.

-g: instala globalmente, para poder executar o comando em diferentes pastas.

@anthropic-ai/claude-code: é o pacote oficial.

Aguarde o término.

Não acrescente sudo ao comando no Windows.

Comando 5 — Conferir a versão

claude --version

Comando 6 — Fazer um diagnóstico

claude doctor

Esse comando ajuda a verificar a instalação e identificar problemas.

4. Entrando na sua conta

Agora execute:

claude

Na primeira execução, o Claude Code apresentará as opções de autenticação disponíveis.

Você poderá utilizar uma conta Claude com um plano compatível, como Pro ou Max, ou utilizar a autenticação pelo Anthropic Console com cobrança de API.

Atenção: assinatura e API não são a mesma coisa. Verifique seu plano, limites e forma de cobrança antes de começar a produzir em grande quantidade.

PARTE 3 — CONSTRUINDO A OFICINA DE VÍDEOS

5. Criando a pasta do projeto

Vamos criar uma pasta exclusiva para o canal.

No PowerShell:

mkdir C:\CANAL_DARK

cd C:\CANAL_DARK

Agora abra o Claude Code dentro dela:

claude

O Claude Code trabalhará dentro da pasta em que foi iniciado.

Por isso, sempre confira se está na pasta certa antes de pedir alterações.

6. Criando a estrutura de arquivos

Vamos organizar tudo para não misturar vídeos, roteiros e referências.

Peça ao Claude:

PROMPT 01 — Criar a estrutura

Quero construir uma oficina completa de produção de vídeos para YouTube.

Crie uma estrutura organizada de pastas dentro deste projeto.

Utilize esta organização:

00_PLANEJAMENTO

01_PESQUISA

02_REFERENCIAS

03_ROTEIROS

04_STORYBOARDS

05_ASSETS

06_PRODUCAO

07_EXPORTADOS

08_PUBLICACAO

Dentro de cada pasta, crie as subpastas necessárias.

Não apague nenhum arquivo existente.

Primeiro mostre a estrutura que pretende criar.

Depois, se estiver tudo correto, crie somente as pastas que ainda não existem.

Ao terminar, mostre a árvore completa do projeto.

7. Criando a memória do Claude

Dentro do Claude Code, digite:

/init

Esse comando prepara o arquivo de instruções do projeto, normalmente chamado:

CLAUDE.md

Pense nele como o manual de regras do funcionário.

Toda vez que o Claude iniciar uma sessão dentro do projeto, poderá consultar essas instruções.

PROMPT 02 — Configurar o produtor

Você será o assistente de produção deste canal do YouTube.

Sua função será:

1. Pesquisar oportunidades de conteúdo.

2. Encontrar canais que demonstrem demanda.

3. Estudar títulos e temas.

4. Ajudar a construir a linha editorial.

5. Desenvolver ideias originais.

6. Estudar referências audiovisuais.

7. Criar roteiros.

8. Criar storyboards.

9. Preparar cenas.

10. Produzir vídeos por código ou por ferramentas externas.

11. Criar narração.

12. Montar e revisar o vídeo final.

REGRAS:

- Nunca invente dados ou fontes.

- Diferencie fatos de hipóteses.

- Sempre registre os links utilizados na pesquisa.

- Nunca copie roteiros, personagens ou cenas de outros canais.

- Use referências para aprender técnicas, não para reproduzir uma obra.

- Siga a linha editorial aprovada.

- Trabalhe por etapas.

- Antes de uma alteração importante, explique o que pretende fazer.

- Não exclua arquivos sem autorização.

- Não publique vídeos sem minha autorização.

Ao finalizar cada etapa, informe:

- o que foi feito;

- quais arquivos foram criados;

- quais problemas foram encontrados;

- o que precisa da minha aprovação;

- qual é a próxima etapa.

Peça ao Claude para salvar essas instruções no arquivo CLAUDE.md.

PARTE 4 — DEFININDO A LINHA EDITORIAL

8. O que é uma linha editorial?

Imagine que você abriu uma loja.

Se hoje vende sapatos, amanhã vende comida, depois vende celulares e no outro dia vende brinquedos, o cliente não sabe exatamente o que esperar da sua loja.

Um canal do YouTube funciona de maneira parecida.

A linha editorial define a identidade do canal.

Ela responde:

Quem queremos atingir?

Sobre o que vamos falar?

Qual problema, curiosidade ou desejo vamos atender?

Qual será o estilo dos vídeos?

Como será a narração?

Qual será a identidade visual?

Quais temas pertencem ao canal?

Quais temas não pertencem?

9. PROMPT 03 — Construir a linha editorial

Quero desenvolver a linha editorial deste canal.

Antes de escrever o documento, faça perguntas para entender minha ideia.

Precisamos definir:

1. Público-alvo.

2. Idioma.

3. País do público.

4. Tema principal.

5. Subnichos.

6. Tipos de assuntos que podemos explorar.

7. Formato dos vídeos.

8. Duração.

9. Estilo de narração.

10. Estilo visual.

11. Diferencial do canal.

12. Assuntos que devemos evitar.

Depois das minhas respostas, crie um documento chamado:

linha_editorial.md

Organize o documento com:

- missão do canal;

- público-alvo;

- promessa ao espectador;

- tema central;

- pilares editoriais;

- subnichos;

- séries de conteúdo;

- formato dos vídeos;

- estilo de roteiro;

- estilo visual;

- tom da narração;

- diferencial competitivo;

- regras de consistência;

- assuntos proibidos ou fora do escopo.

Não invente informações sobre minhas preferências.

Se alguma decisão ainda não estiver definida, marque como "A DECIDIR".

Não pule essa etapa.

A linha editorial será a bússola de toda a produção.

PARTE 5 — PESQUISANDO CANAIS VALIDADOS

10. O que é um canal validado?

Na metodologia apresentada pelo Mago do Algoritmo, a pesquisa começa procurando canais que estejam performando bem recentemente.

O critério que ele destaca é encontrar canais cujo primeiro vídeo publicado tenha sido há aproximadamente três semanas ou menos.

A ideia é observar assuntos e formatos que estejam recebendo atenção agora, em vez de depender apenas de exemplos antigos.

Ele cita pesquisas nos idiomas:

Inglês.

Espanhol.

Alemão.

Francês.

Português, em determinadas situações.

Ele também comenta a possibilidade de estudar italiano e polonês.

11. PROMPT 04 — Encontrar canais recentes

Este prompt organiza o pedido apresentado na transcrição.

Quero encontrar canais do YouTube que estejam performando bem recentemente.

Encontre canais cujo primeiro vídeo publicado tenha sido há três semanas ou menos.

Pesquise nos idiomas:

- Inglês;

- Espanhol;

- Alemão;

- Francês.

Para cada canal, informe:

1. Nome do canal.

2. Link.

3. Idioma.

4. Data do primeiro vídeo.

5. Data dos vídeos recentes.

6. Temas abordados.

7. Títulos que chamam atenção.

8. Formato utilizado.

9. Evidências de desempenho.

10. Possibilidades de adaptação.

Não invente números.

Não confunda data de criação do canal com data do primeiro vídeo publicado.

Quando não conseguir confirmar uma informação, escreva "NÃO CONFIRMADO".

Apresente os links para que eu possa verificar os resultados manualmente.

12. Filtrando os canais

Não vamos aceitar qualquer resultado.

Um canal pode ter um vídeo com muitas visualizações e mesmo assim não ser uma boa oportunidade.

Precisamos analisar:

Se o canal é recente.

Se existem sinais de demanda.

Se outros vídeos também estão recebendo atenção.

Se os assuntos podem render vários episódios.

Se existe espaço para uma abordagem diferente.

Se podemos produzir esse conteúdo com qualidade.

PROMPT 05 — Classificar os canais

Analise os canais encontrados.

Classifique cada um em três grupos:

A — Muito interessante para estudar.

B — Interessante, mas precisa de mais validação.

C — Descartar.

Considere:

- desempenho recente;

- qualidade dos temas;

- estrutura dos títulos;

- variedade de assuntos;

- potencial de continuidade;

- possibilidade de adaptação cultural;

- complexidade da produção;

- concorrência no idioma de destino.

Explique brevemente a classificação.

Não escolha um canal apenas porque um único vídeo teve muitas visualizações.

Mostre as evidências que sustentam a recomendação.

PARTE 6 — ADAPTAÇÃO CULTURAL

13. Não basta traduzir

Esta é uma das ideias mais importantes do vídeo.

O autor explica que prefere adaptar uma estrutura validada para outra cultura em vez de apenas traduzir o título.

Imagine um canal americano sobre cidades e turismo.

O assunto central é universal: viagens.

Podemos estudar a estrutura e criar uma série sobre cidades brasileiras, mexicanas ou espanholas.

Agora imagine um canal sobre o Velho Oeste americano.

Esse tema está muito ligado à cultura americana. Uma simples tradução talvez não funcione para outro público.

A pergunta correta não é:

"Como traduzir esse canal?"

É:

"Como aproveitar a curiosidade que funciona e criar uma ideia que faça sentido para o público que queremos alcançar?"

14. PROMPT 06 — Adaptar as referências

Analise este canal de referência:

[COLE O LINK]

Não quero uma tradução literal.

Quero entender a estrutura validada de temas e títulos e adaptar a ideia para o público brasileiro.

Primeiro identifique:

1. Tema central.

2. Curiosidade principal.

3. Estrutura dos títulos.

4. Temas que parecem gerar mais interesse.

5. Elementos universais.

6. Elementos específicos da cultura original.

Depois proponha 15 ideias adaptadas para o Brasil.

Para cada ideia, apresente:

- título provisório;

- premissa;

- adaptação cultural;

- motivo pelo qual pode interessar;

- diferencial original;

- dificuldade de produção.

Não copie roteiros.

Não faça adaptações artificiais apenas trocando nomes de países, cidades ou objetos.

Elimine ideias fracas.

PARTE 7 — DESENVOLVENDO OS PILARES EDITORIAIS

15. Transformando pesquisa em um plano de conteúdo

Agora temos:

Uma linha editorial.

Canais de referência.

Temas validados.

Ideias adaptadas.

Vamos decidir quais temas realmente pertencem ao nosso canal.

PROMPT 07 — Criar pilares e séries

Leia o arquivo linha_editorial.md e analise a pesquisa de canais validados.

Quero organizar nosso conteúdo em pilares editoriais.

Crie de 3 a 5 pilares.

Para cada pilar, informe:

1. Qual assunto ele aborda.

2. Que curiosidade responde.

3. Quais temas podemos explorar.

4. Exemplos de títulos.

5. Possibilidades de séries.

6. Diferencial em relação aos canais de referência.

7. Risco de produzir conteúdos repetitivos.

Depois proponha três séries recorrentes para o canal.

Não aprove ideias que não combinem com a linha editorial.

Apresente tudo para minha aprovação antes de atualizar o documento.

PARTE 8 — ESTUDANDO A REFERÊNCIA VISUAL

16. O Claude precisa aprender o estilo de produção

Na transcrição, o criador escolhe uma animação de referência e envia ao agente.

Ele pede que o agente estude a animação para compreender como produzir algo com características semelhantes.

A ideia é entender:

Estética.

Personagens.

Cenários.

Câmera.

Movimento.

Iluminação.

Cortes.

Ritmo.

Narração.

Efeitos sonoros.

Não queremos copiar a obra. Queremos aprender sua linguagem visual.

17. PROMPT 08 — Estudar uma referência

Vou fornecer uma referência de vídeo.

Estude cuidadosamente sua linguagem audiovisual.

Não copie personagens, roteiro, falas, cenários ou identidade visual.

Quero compreender como produzir um vídeo original utilizando características gerais de linguagem semelhantes.

Analise:

1. Estilo visual.

2. Paleta de cores.

3. Iluminação.

4. Personagens.

5. Cenários.

6. Enquadramentos.

7. Movimentos de câmera.

8. Velocidade dos cortes.

9. Duração dos planos.

10. Transições.

11. Efeitos sonoros.

12. Música.

13. Narração.

14. Organização narrativa.

Depois explique:

- quais ferramentas serão necessárias;

- como as cenas serão produzidas;

- quais arquivos precisam ser criados;

- qual método técnico é mais adequado.

Não comece a produzir ainda.

Primeiro entregue um relatório técnico.

PARTE 9 — CRIANDO O ROTEIRO

18. Transformando uma ideia em uma história

Agora que o agente conhece a linha editorial e estudou a referência, vamos criar o roteiro.

O vídeo demonstrado na transcrição utiliza um exemplo de aproximadamente 30 segundos.

O importante é que o tempo esteja definido.

Um roteiro curto não pode ter introduções intermináveis.

Ele precisa de:

Gancho.

Contexto.

Progressão.

Virada.

Encerramento.

19. PROMPT 09 — Criar o roteiro

Quero produzir um vídeo sobre:

[INSIRA A IDEIA APROVADA]

Duração: 30 segundos.

Formato: vertical 9:16.

Utilize a linha editorial do canal.

Crie um roteiro original com:

1. Uma abertura forte.

2. Contexto explicado rapidamente.

3. Progressão dos acontecimentos.

4. Uma virada interessante.

5. Um encerramento satisfatório.

Cada frase deve ter uma função.

Não utilize introduções desnecessárias.

Evite repetições.

A narração precisa soar natural quando falada.

Depois entregue:

- título provisório;

- roteiro completo;

- duração estimada por trecho;

- cenas necessárias;

- efeitos sonoros sugeridos.

Não produza o vídeo ainda.

Primeiro apresente o roteiro para aprovação.

PARTE 10 — CRIANDO O STORYBOARD

20. O que é storyboard?

É a divisão do roteiro em cenas.

Imagine uma história em quadrinhos.

Cada quadrinho representa uma parte do vídeo.

O storyboard mostra exatamente o que o espectador deverá enxergar enquanto escuta a narração.

21. PROMPT 10 — Dividir o roteiro em cenas

Transforme o roteiro aprovado em um storyboard completo.

Para cada cena, informe:

1. Número da cena.

2. Duração.

3. Trecho exato da narração.

4. O que aparece na tela.

5. Personagem principal.

6. Cenário.

7. Enquadramento.

8. Movimento.

9. Efeito sonoro.

10. Transição.

Cada cena precisa ajudar a contar a história.

Não repita o mesmo enquadramento sem necessidade.

Garanta que a duração total do storyboard corresponda ao roteiro.

Não produza imagens nem vídeos ainda.

Primeiro apresente a tabela de cenas para aprovação.

PARTE 11 — ESCOLHENDO COMO O VÍDEO SERÁ PRODUZIDO

22. Existem métodos diferentes

A transcrição explica dois caminhos principais.

Método A — Animação por código

Neste método, o personagem, os objetos, o cenário e os movimentos são construídos por programação.

O agente pode utilizar uma tecnologia como Remotion ou outra solução adequada.

O vídeo não depende necessariamente de imagens geradas uma por uma.

O código desenha e anima os elementos.

Vantagem: maior controle de posições, movimentos e consistência dos personagens.

Desvantagem: exige preparação técnica e programação.

Método B — Documentário com imagens e vídeos de apoio

Neste método, o roteiro é acompanhado por:

Fotografias.

Vídeos.

Mapas.

Gráficos.

Animações.

Elementos visuais ilustrativos.

O agente precisa selecionar os materiais, organizar a sequência e sincronizar tudo com a narração.

Método C — Vídeo generativo

Aqui serviços externos criam clipes a partir de instruções e referências.

Pode ser útil quando queremos cenas mais complexas ou movimentos difíceis de desenhar por código.

É necessário avaliar custos, limites e qualidade.

PARTE 12 — PRODUZINDO A ANIMAÇÃO POR CÓDIGO

23. PROMPT 11 — Preparar o ambiente

Este prompt é complementar e organiza a preparação técnica.

Quero transformar o storyboard aprovado em uma animação original feita por código.

Primeiro analise o projeto atual.

Verifique:

1. Quais arquivos já existem.

2. Quais ferramentas estão instaladas.

3. Se existe um projeto de vídeo.

4. Qual tecnologia é mais adequada.

5. Quais dependências serão necessárias.

6. Como o vídeo será renderizado.

Não instale nada ainda.

Primeiro apresente o plano técnico.

Explique o que será necessário em linguagem simples e aguarde minha aprovação.

24. PROMPT 12 — Construir o vídeo

Na demonstração da transcrição, o autor faz questão de esclarecer que não quer imagens separadas, e sim uma animação completa por código.

Este é o pedido organizado:

Agora implemente a animação por código.

Utilize o storyboard aprovado.

Não gere imagens estáticas separadas por inteligência artificial.

Quero que o vídeo seja construído por programação.

Crie:

- personagens;

- cenários;

- objetos;

- movimentos;

- enquadramentos;

- transições;

- efeitos visuais.

Mantenha os personagens visualmente consistentes.

Sincronize as cenas com a narração.

Utilize o formato vertical 9:16.

Organize o projeto por cenas.

Não sobrescreva arquivos finais existentes.

Depois execute a renderização.

Verifique se o MP4 foi criado e se a duração está correta.

Gere uma prévia para revisão.

25. O que o Claude Code deverá fazer

Dependendo da tecnologia instalada, o agente poderá:

Preparar o projeto.

Criar arquivos de programação.

Desenhar os personagens.

Criar os cenários.

Construir movimentos.

Sincronizar eventos.

Preparar a narração.

Executar a renderização.

Corrigir erros.

Entregar o vídeo de prévia.

Não presuma que tudo isso já está instalado. O próprio agente deve conferir o ambiente e explicar as dependências.

PARTE 13 — PRODUZINDO DOCUMENTÁRIOS

26. Quando o vídeo não é uma animação

Para documentários, o fluxo precisa de outras ferramentas.

O agente deve identificar o que precisa mostrar enquanto a narração acontece.

Exemplo:

A narração fala sobre uma cidade.

A tela pode mostrar:

Mapa da cidade.

Imagens do local.

Fotografias históricas.

Vídeos de apoio.

Gráficos.

Textos explicativos.

27. PROMPT 13 — Planejamento documental

Quero transformar este roteiro em um documentário original.

Divida o roteiro em cenas.

Para cada trecho, identifique:

1. Imagem necessária.

2. Vídeo de apoio necessário.

3. Gráfico ou mapa necessário.

4. Fonte possível.

5. Duração na tela.

6. Movimento de câmera.

7. Efeito visual.

8. Relação com a narração.

Priorize materiais próprios e bancos de mídia com licença compatível.

Registre a fonte de cada material.

Não utilize imagens ou vídeos de terceiros sem verificar as condições de uso.

Se a licença não puder ser confirmada, não utilize o arquivo.

Apresente o plano de produção antes de começar.

Importante: a transcrição menciona busca em bancos de imagens e materiais de apoio. Isso não significa que qualquer imagem encontrada no Google ou qualquer vídeo do YouTube possa ser reutilizado livremente.

PARTE 14 — CRIANDO A NARRAÇÃO

28. O vídeo também precisa de uma boa voz

Na transcrição, o criador explica que utiliza voz gerada por IA.

Ele menciona uma voz gratuita da Microsoft e alternativas como ElevenLabs e Dark Planner para melhorar a qualidade.

A ferramenta escolhida depende do orçamento e do resultado desejado.

29. PROMPT 14 — Preparar a voz

Prepare a narração deste roteiro.

Idioma: [IDIOMA].

País do público: [PAÍS].

Tom: [ESTILO].

Duração desejada: [TEMPO].

A voz precisa ser:

- clara;

- natural;

- agradável;

- bem pronunciada;

- adequada ao público.

Divida a narração por cena.

Marque as pausas.

Indique a emoção de cada trecho.

Não altere o significado do roteiro.

Se a narração não couber no tempo, proponha uma versão reduzida.

30. Conferindo o áudio

Antes de finalizar, verifique:

A voz está clara?

As palavras estão corretas?

A narração está sincronizada?

A música está abaixo da voz?

Os efeitos sonoros fazem sentido?

Existem ruídos?

O volume está equilibrado?

Nunca compartilhe chaves de API ou credenciais em documentos públicos.

PARTE 15 — MONTANDO O VÍDEO FINAL

31. PROMPT 15 — Montagem completa

Agora quero montar o vídeo final.

Utilize os arquivos aprovados do projeto.

Organize as cenas de acordo com o storyboard.

Inclua:

- animação ou imagens;

- narração;

- música;

- efeitos sonoros;

- transições;

- títulos;

- legendas.

Sincronize todos os elementos.

Respeite o formato 9:16.

Não distorça imagens ou personagens.

Revise a ortografia das legendas.

Não utilize materiais sem licença confirmada.

Primeiro produza uma prévia.

Depois de aprovada, renderize o MP4 final em uma pasta nova.

Não sobrescreva versões anteriores.

32. Conferindo o arquivo

Uma mensagem dizendo que o render terminou não é suficiente.

Precisamos conferir o vídeo.

Se FFmpeg estiver instalado, podemos usar o comando ffprobe:

ffprobe -v error -show_entries format=duration:stream=codec_name,width,height,r_frame_rate -of default=noprint_wrappers=1 "C:\CANAL_DARK\07_EXPORTADOS\video_final.mp4"

Ele ajuda a verificar:

Duração.

Resolução.

Codec.

Taxa de quadros.

Configurações de referência:

Shorts:

9:16.

1080 × 1920.

MP4.

H.264.

Áudio AAC.

Vídeos horizontais:

16:9.

1920 × 1080.

MP4.

H.264.

Áudio AAC.

PARTE 16 — REVISÃO FINAL

33. PROMPT 16 — Auditoria do vídeo

Faça uma auditoria completa do vídeo finalizado.

Verifique:

1. Duração.

2. Resolução.

3. Formato.

4. Áudio.

5. Sincronização.

6. Legendas.

7. Cenas repetidas.

8. Cenas vazias.

9. Problemas visuais.

10. Continuidade dos personagens.

11. Relação entre narração e imagens.

12. Direitos de uso dos materiais.

Classifique os problemas como:

- BLOQUEADOR;

- IMPORTANTE;

- MELHORIA.

Não declare o vídeo aprovado se algum item importante não puder ser verificado.

Explique o que precisa ser corrigido.

Depois disso, assista ao vídeo inteiro.

Não pule essa etapa.

PARTE 17 — COMO PRODUZIR MAIS VÍDEOS

34. Ensinando o agente a repetir o processo

Na transcrição, o autor explica que, depois que o agente aprende a trabalhar com determinado estilo, ele consegue produzir outros vídeos seguindo aquele método.

O agente pode reaproveitar:

Estrutura de pastas.

Modelo de storyboard.

Configuração de renderização.

Padrões técnicos.

Ficha visual.

Regras de roteiro.

Mas cada episódio precisa ter uma história e uma contribuição próprias.

35. PROMPT 17 — Criar quatro novas ideias

Com base na linha editorial aprovada, proponha quatro novos vídeos.

Cada vídeo precisa ter:

1. Premissa própria.

2. Título provisório.

3. Curiosidade central.

4. Estrutura narrativa.

5. Elemento original.

6. Possibilidades visuais.

7. Diferencial em relação aos vídeos anteriores.

Compare as quatro ideias.

Identifique se alguma está repetindo a estrutura de um vídeo anterior sem acrescentar valor.

Apresente as propostas antes de começar a produção.

Não transforme a oficina em uma fábrica de vídeos quase idênticos.

O YouTube esclareceu que conteúdo repetitivo ou produzido em massa pode ser considerado inautêntico para fins de monetização. Usar IA não é, por si só, uma violação; o conteúdo precisa oferecer originalidade e valor ao público.

PARTE 18 — TODOS OS COMANDOS DE INSTALAÇÃO E OPERAÇÃO

Comando

Onde digitar

Função

node -v

PowerShell

Verificar Node.js

npm -v

PowerShell

Verificar npm

git --version

PowerShell

Verificar Git

npm install -g @anthropic-ai/claude-code

PowerShell

Instalar Claude Code

claude --version

PowerShell

Conferir versão

claude doctor

PowerShell

Diagnóstico

claude

PowerShell

Abrir Claude Code

/init

Dentro do Claude

Preparar instruções do projeto

/exit

Dentro do Claude

Encerrar sessão

claude update

PowerShell

Atualizar ferramenta

claude --continue

PowerShell

Continuar conversa anterior

claude --permission-mode plan

PowerShell

Iniciar em modo de planejamento

Não utilize comandos desconhecidos sem entender o que fazem.

Evite pular confirmações de segurança.

PARTE 19 — O MAPA COMPLETO DA PRODUÇÃO

A ordem de trabalho recomendada é:

Instalar Claude Code.

Autenticar a conta.

Criar a pasta do projeto.

Criar CLAUDE.md.

Configurar as regras do agente.

Definir o público.

Criar a linha editorial.

Pesquisar canais validados.

Conferir os canais manualmente.

Analisar títulos e temas.

Adaptar as ideias para a cultura desejada.

Definir os pilares editoriais.

Estudar um vídeo de referência.

Escolher o método de produção.

Criar o título.

Criar o roteiro.

Criar o storyboard.

Produzir as cenas.

Criar a narração.

Montar o vídeo.

Renderizar o MP4.

Revisar.

Corrigir.

Preparar a publicação.

Observar os resultados e melhorar o próximo vídeo.

Checklist de conclusão

Claude Code instalado.

Conta autenticada.

Projeto organizado.

Linha editorial aprovada.

Canais de referência verificados.

Ideia original escolhida.

Referência audiovisual estudada.

Roteiro aprovado.

Storyboard aprovado.

Cenas produzidas.

Narração pronta.

Montagem concluída.

Legendas revisadas.

MP4 conferido.

Direitos dos materiais verificados.

Publicação preparada.

PARTE 20 — FONTES E LIMITES DESTE MANUAL

Vídeos enviados

Foram localizados na conversa:

“R$ 47.451,48 em 1 Mês com um Canal de IA Sem Aparecer” — Edu Dark.

“Como uso CLAUDE pra monetizar canais toda semana” — Mago do Algoritmo.

“Liberei um curso completo de canal dark + claude code” — Mago do Algoritmo.

“Fiz 2 MILHÕES de views com o CLAUDE” — Planeta Desmontado.

A transcrição integral pesquisável disponível foi a do segundo vídeo.

Os outros três foram enviados em MP4, mas não foi possível extrair suas falas completas nesta sessão. Por isso, não atribuí a eles comandos ou prompts específicos que não consegui verificar.

Os prompts deste manual que vão além das instruções identificáveis na transcrição foram elaborados para completar o processo de maneira prática.

Documentação oficial

Claude Code — instalação:https://docs.anthropic.com/en/docs/claude-code/getting-started

Claude Code — comandos:https://docs.anthropic.com/en/docs/claude-code/cli-usage

Claude Code com planos Pro e Max:https://support.anthropic.com/en/articles/11145838-using-claude-code-with-your-pro-or-max-plan

Claude Desktop:https://support.anthropic.com/pt/articles/10065433-instalando-o-claude-para-desktop

Políticas de monetização do YouTube:https://support.google.com/youtube/answer/1311392

CONCLUSÃO

O segredo deste método não é pedir tudo em uma única mensagem.

É construir uma sequência.

Primeiro, o Claude entende o canal.

Depois, pesquisa o mercado.

Em seguida, encontra referências, entende o que funciona e ajuda a adaptar as ideias.

Só então começa a escrever, planejar e produzir.

A inteligência artificial acelera a execução, mas a escolha editorial, a originalidade e a aprovação final continuam sendo responsabilidades do criador.

Primeiro escolha o que merece ser produzido. Depois ensine o Claude a produzir.
