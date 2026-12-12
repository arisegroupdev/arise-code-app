# Procedimento obrigatório — folha única de frames

## Objetivo

Inspecionar visualmente todos os stills de um episódio em uma única folha de contato, com imagens reais decodificadas, numeração e proporção preservada. A folha é um artefato de inspeção, não substitui a inspeção individual quando um detalhe não puder ser avaliado em miniatura.

## Procedimento

1. Identifique o projeto ativo, o motor `animated-shorts` e o identificador exato do episódio.
2. Consulte `list_video_stills` para obter a lista real de PNGs. Não presuma que os arquivos são `s01.png` até `s20.png`; use os IDs e caminhos retornados.
3. Confirme que os arquivos existem e que a listagem não está vazia.
4. Abra a ferramenta **Galeria de frames** no botão `+` do CHAT ou do CODE. Ela carrega os PNGs pelo esquema de mídia local, decodifica cada imagem e compõe uma única folha PNG com todas as imagens disponíveis.
5. Escolha o episódio correto no campo da galeria. A ferramenta deve exibir quantidade de imagens e dimensões da folha.
6. Aguarde a decodificação. Se qualquer imagem falhar, a galeria deve informar o erro e não declarar a folha como concluída.
7. Visualize a folha na interface e use **Baixar folha PNG** para exportar a composição.
8. Para a auditoria, apresente a folha diretamente na conversa como imagem renderizada ou anexo visual. Não apresente apenas um caminho local ou um link de texto.
9. Inspecione a folha inteira e, quando houver suspeita de defeito, abra o still original em resolução completa.
10. Registre quais IDs foram efetivamente inspecionados. Não marque imagens como aprovadas apenas porque foram listadas, decodificadas ou incluídas na folha.

## Regras de integridade

- Nunca sobrescreva, renomeie ou exclua os stills originais.
- Nunca gere novos stills apenas para criar uma folha de contato.
- Nunca invente imagens ausentes ou substitua falhas por placeholders sem identificá-los.
- A folha deve incluir todos os PNGs válidos retornados para o episódio, não apenas os primeiros 20.
- Preserve proporção, ordem crescente do ID e rótulos legíveis.
- Se a exportação ou a exibição na conversa não for possível, informe a limitação e o caminho real do artefato; não alegue que foi anexado.
- A aprovação de stills é uma decisão separada e exige confirmação explícita do usuário.

## Saída mínima

- Identificador do projeto e episódio.
- Quantidade de stills encontrados e decodificados.
- IDs incluídos.
- Dimensões da folha.
- Resultado da exportação.
- Resultado da inspeção visual, separando fatos observados de hipóteses.
