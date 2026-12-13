# ARISE CODE

**Criado por Rezin Arise.** © 2026 Todos os direitos reservados — veja o arquivo [LICENSE](LICENSE).

Programa para Windows que cria vídeos curtos animados com a assistente Miku.

## Como instalar

1. **[Baixar o ARISE CODE para Windows](https://github.com/arisegroupdev/arise-code-app/releases/latest/download/ARISE-CODE-Instalador.exe)** (cerca de 254 MB).
2. Dê dois cliques nele.
3. Se o Windows mostrar **"O Windows protegeu o computador"**, clique em **Mais informações** e depois em **Executar assim mesmo**. O aviso aparece porque o instalador não tem assinatura digital paga.
4. Escolha a pasta e conclua. Não precisa de senha de administrador.
5. Abra pelo atalho **ARISE CODE** na área de trabalho.

## Google Drive (opcional)

Só é preciso se você quiser guardar os vídeos prontos no seu Drive. Sem ele, o app cria os vídeos normalmente no computador.

1. Baixe o [Google Drive para computador](https://www.google.com/intl/pt-BR/drive/download/).
2. Instale e entre com a sua conta Google.
3. Confira no Explorador de Arquivos se apareceu a pasta **Meu Drive**.
4. Feche o ARISE CODE e abra de novo.

Quando um vídeo ficar pronto, a Miku pergunta se pode salvar no Drive. Ele vai para `Meu Drive/ARISE CODE`, na sua própria conta.

## Primeiro uso

- Em **Configurações → Chaves de API**, cole a sua chave da OpenAI. O uso é cobrado na sua conta da OpenAI.
- No primeiro vídeo, o app pergunta se pode baixar os componentes do motor de vídeo (precisa de internet, só uma vez).
- O Node e o FFmpeg já vêm dentro do instalador.

## Ainda não vem no instalador

- **Voz clonada**: precisa de Python e de modelos grandes, instalados à parte.

## Licenças

- O motor de vídeo usa o [Remotion](https://www.remotion.dev/license): gratuito para pessoas e empresas com até 3 funcionários; acima disso é preciso licença própria.
- FFmpeg (GPL) acompanha o instalador, com a licença na pasta de instalação.
- Objetos, texturas e sons de terceiros mantêm as licenças indicadas em cada pasta (CC0 e CC-BY).
