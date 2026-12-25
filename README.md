# Meu Repertório — PWA

Primeira versão compartilhável e offline do repertório do Thiago. Amigos apenas visualizam; não há edição do repertório, login nem Play Store nesta versão.

## Conteúdo

- `index.html`, `styles.css`, `app.js` — interface mobile-first em pt-BR
- `data/songs.json` — 91 músicas exportadas do app “Meu Repertório” em 2026-12-25 (artista, tom, intro, primeira linha, letra e cifra; cifra no tom original)
- `manifest.webmanifest` + `icons/` — instalação na tela inicial
- `sw.js` — service worker que guarda interface, ícones e dados para uso offline após a primeira abertura com internet

Funcionalidades: busca sem acento por título/artista, lista alfabética, detalhe com abas Letra/Cifra, ajuste de fonte, favoritos e lista do evento reordenável — favoritos, lista e fonte ficam no `localStorage` de cada aparelho.

## Testar localmente

Service worker exige `http://localhost` ou HTTPS (não funciona abrindo o arquivo direto):

```bash
cd ~/workspace/repertorio-pwa
python3 -m http.server 8765
```

Abra `http://localhost:8765`. Para testar offline no navegador: carregue uma vez, depois ative “Offline” nas ferramentas de desenvolvedor (Network) e recarregue.

## Publicar depois (não executado)

Escolha uma hospedagem estática gratuita, sempre na conta do Thiago e com o ok dele:

- **Firebase Hosting:** criar projeto no console do Firebase, instalar `firebase-tools`, `firebase login`, `firebase init hosting` apontando a pasta pública para esta pasta, depois `firebase deploy --only hosting`.
- **Cloudflare Pages:** criar projeto Pages, conectar o repositório ou fazer upload direto desta pasta; sem comando de build, diretório de saída = raiz da pasta.
- **GitHub Pages:** subir esta pasta para um repositório, em Settings → Pages publicar a partir da branch/pasta raiz.

Depois de publicado, compartilhar o link (ou QR Code do link) com os amigos; cada um instala pela tela inicial conforme as instruções dentro do app. PWA exige HTTPS em produção — as três opções acima já servem HTTPS.

## Atualizar o repertório

Quando músicas mudarem no app atual “Meu Repertório”:

1. Exportar de novo pelas ações do app (`listsongs`, conferindo com `getsong` se necessário) e regenerar `data/songs.json` no mesmo formato (`version`, `count`, `songs[]` com `id`, `title`, `artist`, `musicalKey`, `introChord`, `lyricsStart`, `fullLyrics`, `chords`).
2. Trocar a versão do cache em `sw.js` (constante `CACHE`), senão aparelhos já instalados podem continuar com os dados antigos.
3. Republicar a pasta na hospedagem escolhida. Favoritos/lista do evento dos amigos são por `id` da música, então manter os ids estáveis preserva as listas deles.
