'use strict';
const $ = (s) => document.querySelector(s);
const normalizar = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ler = (chave, padrao) => { try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; } };
const salvar = (chave, valor) => localStorage.setItem(chave, JSON.stringify(valor));

let musicas = [];
let visao = 'todas';
let atual = null;
let aba = 'letra';
let favoritos = new Set(ler('repertorio:favoritos', []));
let evento = ler('repertorio:evento', []);
let fonte = Number(ler('repertorio:fonte', 18)) || 18;
let nomeUsuario = String(ler('repertorio:nome', '') || '');
let tema = ['neon', 'samba', 'premium', 'azul'].includes(ler('repertorio:tema', 'neon')) ? ler('repertorio:tema', 'neon') : 'neon';
let abaPadrao = ler('repertorio:aba-padrao', 'letra') === 'cifra' ? 'cifra' : 'letra';
const COR_TEMA = { neon: '#1a0533', samba: '#06281c', premium: '#000000', azul: '#041e3a' };
let velocidade = Math.min(10, Math.max(1, Number(ler('repertorio:velocidade', 3)) || 3));
let rolando = false;
let pausado = false;
let quadroRolagem = null;
let ultimoQuadro = null;
let posicaoRolagem = 0;
let travaTela = null;

function persistir() {
  salvar('repertorio:favoritos', [...favoritos]);
  salvar('repertorio:evento', evento);
  salvar('repertorio:fonte', fonte);
  salvar('repertorio:velocidade', velocidade);
  salvar('repertorio:nome', nomeUsuario);
  salvar('repertorio:tema', tema);
  salvar('repertorio:aba-padrao', abaPadrao);
  $('#qtd-evento').textContent = evento.length ? `(${evento.length})` : '';
  sincronizarConfig();
}
function sincronizarConfig() {
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]').setAttribute('content', COR_TEMA[tema]);
  $('#titulo-app').textContent = nomeUsuario ? `Repertório de ${nomeUsuario}` : 'Meu Repertório';
  const campoNome = $('#cfg-nome');
  if (document.activeElement !== campoNome) campoNome.value = nomeUsuario;
  document.querySelectorAll('[data-tema-opcao]').forEach((b) => b.classList.toggle('ativo', b.dataset.temaOpcao === tema));
  document.querySelectorAll('[data-aba-padrao]').forEach((b) => b.classList.toggle('ativo', b.dataset.abaPadrao === abaPadrao));
  $('#cfg-fonte-rotulo').textContent = `${fonte}px`;
  $('#cfg-vel-rotulo').textContent = `Vel. ${velocidade}`;
}
function porId(id) { return musicas.find((m) => m.id === id); }

function filtradas() {
  let base = musicas;
  if (visao === 'favoritos') base = base.filter((m) => favoritos.has(m.id));
  if (visao === 'evento') base = evento.map(porId).filter(Boolean);
  const termo = normalizar($('#busca').value.trim());
  if (!termo) return base;
  return base.filter((m) => normalizar(`${m.title} ${m.artist}`).includes(termo));
}

function renderLista() {
  const lista = $('#lista');
  const itens = filtradas();
  lista.innerHTML = '';
  $('#status').textContent = visao === 'evento'
    ? `${itens.length} música(s) na lista do evento, na ordem de tocar.`
    : `${itens.length} de ${musicas.length} música(s).`;
  const vazio = $('#vazio');
  vazio.classList.toggle('oculto', itens.length > 0);
  vazio.textContent = visao === 'favoritos'
    ? 'Nenhum favorito ainda. Abra uma música e toque em “Favoritar”.'
    : visao === 'evento'
      ? 'Lista do evento vazia. Abra uma música e toque em “Adicionar ao evento”.'
      : 'Nenhuma música encontrada para essa busca.';

  itens.forEach((m, indice) => {
    const li = document.createElement('li');
    li.className = 'item';
    const abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.className = 'abrir';
    const titulo = document.createElement('strong');
    titulo.textContent = (visao === 'evento' ? `${indice + 1}. ` : '') + m.title;
    const sub = document.createElement('small');
    sub.textContent = [m.artist, (m.lyricsStart || '').split('\n')[0]].filter(Boolean).join(' · ');
    abrir.append(titulo, sub);
    abrir.addEventListener('click', () => abrirMusica(m.id));
    const tom = document.createElement('span');
    tom.className = 'tom';
    tom.textContent = m.musicalKey || '—';
    tom.title = 'Tom';
    li.append(abrir, tom);

    if (visao === 'evento') {
      const ordem = document.createElement('div');
      ordem.className = 'ordem';
      const subir = document.createElement('button');
      subir.type = 'button'; subir.textContent = '↑'; subir.setAttribute('aria-label', `Subir ${m.title}`);
      subir.disabled = indice === 0;
      subir.addEventListener('click', () => mover(indice, -1));
      const descer = document.createElement('button');
      descer.type = 'button'; descer.textContent = '↓'; descer.setAttribute('aria-label', `Descer ${m.title}`);
      descer.disabled = indice === itens.length - 1;
      descer.addEventListener('click', () => mover(indice, 1));
      ordem.append(subir, descer);
      li.append(ordem);
    }
    lista.append(li);
  });
}
function mover(indice, delta) {
  const destino = indice + delta;
  if (destino < 0 || destino >= evento.length) return;
  [evento[indice], evento[destino]] = [evento[destino], evento[indice]];
  persistir(); renderLista();
}

function mostrarVisao(nova) {
  pararRolagem();
  visao = nova;
  document.querySelectorAll('[data-visao]').forEach((b) => b.classList.toggle('ativo', b.dataset.visao === nova));
  $('#detalhe').classList.add('oculto');
  $('#visao-ajuda').classList.toggle('oculto', nova !== 'ajuda');
  $('#visao-config').classList.toggle('oculto', nova !== 'config');
  $('#visao-lista').classList.toggle('oculto', nova === 'ajuda' || nova === 'config');
  if (nova !== 'ajuda' && nova !== 'config') renderLista();
  window.scrollTo({ top: 0 });
}

// Quebra linhas longas da cifra para caber na largura da tela, sem rolagem
// horizontal. Linha de acordes + linha de letra são quebradas nas mesmas
// colunas, para o acorde continuar em cima da palavra certa.
function ehLinhaDeAcordes(linha) {
  const tokens = linha.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return false;
  const acorde = /^[[\]()A-G0-9#bx°º+\-/|.^]+$/;
  const raiz = /^[(\[]?[A-G][#b]?/;
  const parecidos = tokens.filter((t) => acorde.test(t)).length;
  return parecidos / tokens.length >= 0.6 && tokens.some((t) => raiz.test(t));
}
function pontoDeQuebra(a, b, colunas) {
  for (let p = colunas; p >= Math.max(12, colunas - 14); p--) {
    const fimA = p >= a.length || a[p] === ' ';
    const fimB = p >= b.length || b[p] === ' ';
    if (fimA && fimB) return p;
  }
  return colunas;
}
function quebrarPar(acordes, letra, colunas) {
  const saida = [];
  let a = acordes;
  let b = letra;
  while (Math.max(a.length, b.length) > colunas) {
    const p = pontoDeQuebra(a, b, colunas);
    const segA = a.slice(0, p).replace(/\s+$/, '');
    const segB = b.slice(0, p).replace(/\s+$/, '');
    if (segA) saida.push(segA);
    if (segB) saida.push(segB);
    a = a.slice(p);
    b = b.slice(p);
    if (a.startsWith(' ') && b.startsWith(' ')) { a = a.slice(1); b = b.slice(1); }
    if (!a.trim()) { saida.push(...quebrarLinha(b.trimStart(), colunas)); return saida; }
    if (!b.trim()) { saida.push(...quebrarLinha(a.trimStart(), colunas)); return saida; }
  }
  if (a.trim()) saida.push(a.replace(/\s+$/, ''));
  if (b.trim()) saida.push(b.replace(/\s+$/, ''));
  return saida;
}
function quebrarLinha(linha, colunas) {
  const saida = [];
  let resto = linha.replace(/\s+$/, '');
  while (resto.length > colunas) {
    let p = resto.lastIndexOf(' ', colunas);
    if (p < Math.max(12, colunas - 14)) p = colunas;
    saida.push(resto.slice(0, p).replace(/\s+$/, ''));
    resto = resto.slice(p).trimStart();
  }
  if (resto) saida.push(resto);
  return saida;
}
function ajustarCifra(texto, colunas) {
  const linhas = (texto || '').split('\n');
  const saida = [];
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i].replace(/\s+$/, '');
    const proxima = (linhas[i + 1] || '').replace(/\s+$/, '');
    if (ehLinhaDeAcordes(linha) && proxima.trim() && !ehLinhaDeAcordes(proxima)) {
      saida.push(...quebrarPar(linha, proxima, colunas));
      i++;
    } else if (linha.trim()) {
      saida.push(...quebrarLinha(linha, colunas));
    } else {
      saida.push('');
    }
  }
  return saida.join('\n');
}

// Rolagem automática da letra/cifra, com velocidade ajustável e tela acesa.
function atualizarRolagem() {
  $('#rolagem-btn').textContent = rolando ? '⏸ Pausar' : (pausado ? '▶ Continuar' : '▶ Rolar');
  $('#vel-rotulo').textContent = `Vel. ${velocidade}`;
}
async function travarTela() {
  try { travaTela = await navigator.wakeLock?.request('screen'); } catch { travaTela = null; }
}
function soltarTela() {
  travaTela?.release().catch(() => {});
  travaTela = null;
}
function pararRolagem(resetar = true) {
  rolando = false;
  if (resetar) pausado = false;
  if (quadroRolagem) cancelAnimationFrame(quadroRolagem);
  quadroRolagem = null;
  ultimoQuadro = null;
  soltarTela();
  atualizarRolagem();
}
function passoRolagem(agora) {
  if (!rolando) return;
  if (ultimoQuadro === null) ultimoQuadro = agora;
  const segundos = Math.min(0.1, (agora - ultimoQuadro) / 1000);
  ultimoQuadro = agora;
  const pixelsPorSegundo = 12 * Math.pow(1.35, velocidade - 1);
  posicaoRolagem += pixelsPorSegundo * segundos;
  const texto = $('#d-texto');
  texto.scrollTop = posicaoRolagem;
  const fim = texto.scrollHeight - texto.clientHeight - 2;
  if (posicaoRolagem >= fim) { pararRolagem(); return; }
  quadroRolagem = requestAnimationFrame(passoRolagem);
}
function iniciarRolagem() {
  const texto = $('#d-texto');
  const barra = document.querySelector('.rolagem');
  const destino = barra.getBoundingClientRect().top + window.scrollY - 150;
  window.scrollTo(0, Math.max(0, destino));
  if (!pausado && texto.scrollTop >= texto.scrollHeight - texto.clientHeight - 4) {
    texto.scrollTop = 0;
  }
  pausado = false;
  rolando = true;
  posicaoRolagem = texto.scrollTop;
  ultimoQuadro = null;
  atualizarRolagem();
  travarTela();
  quadroRolagem = requestAnimationFrame(passoRolagem);
}

function renderDetalhe() {
  if (!atual) return;
  $('#d-titulo').textContent = atual.title;
  $('#d-artista').textContent = atual.artist || '';
  $('#d-tom').textContent = atual.musicalKey ? `Tom: ${atual.musicalKey}` : '';
  $('#d-intro').textContent = atual.introChord ? `Intro: ${atual.introChord}` : '';
  $('#d-favorito').textContent = favoritos.has(atual.id) ? '★ Favorito' : '☆ Favoritar';
  $('#d-evento').textContent = evento.includes(atual.id) ? 'Remover do evento' : 'Adicionar ao evento';
  $('#aba-letra').classList.toggle('ativo', aba === 'letra');
  $('#aba-cifra').classList.toggle('ativo', aba === 'cifra');
  const texto = $('#d-texto');
  texto.className = aba === 'cifra' ? 'cifra' : '';
  if (aba === 'cifra') {
    const tamanho = Math.max(11, Math.min(17, fonte - 4));
    texto.style.fontSize = `${tamanho}px`;
    texto.textContent = atual.chords || '';
    const estilo = getComputedStyle(texto);
    const largura = texto.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
    const colunas = Math.max(24, Math.floor(largura / (tamanho * 0.61)));
    texto.textContent = ajustarCifra(atual.chords || '', colunas);
  } else {
    texto.style.fontSize = `${fonte}px`;
    texto.textContent = atual.fullLyrics || '';
  }
  atualizarRolagem();
}
function abrirMusica(id) {
  pararRolagem();
  atual = porId(id);
  if (!atual) return;
  aba = abaPadrao;
  $('#visao-lista').classList.add('oculto');
  $('#visao-ajuda').classList.add('oculto');
  $('#detalhe').classList.remove('oculto');
  renderDetalhe();
  $('#d-texto').scrollTop = 0;
  window.scrollTo({ top: 0 });
}

document.querySelectorAll('[data-visao]').forEach((b) => b.addEventListener('click', () => mostrarVisao(b.dataset.visao)));
$('#btn-config').addEventListener('click', () => mostrarVisao('config'));
$('#cfg-nome').addEventListener('input', (e) => { nomeUsuario = e.target.value.trim(); persistir(); });
document.querySelectorAll('[data-tema-opcao]').forEach((b) => b.addEventListener('click', () => { tema = b.dataset.temaOpcao; persistir(); }));
document.querySelectorAll('[data-aba-padrao]').forEach((b) => b.addEventListener('click', () => { abaPadrao = b.dataset.abaPadrao; persistir(); }));
$('#cfg-fonte-menor').addEventListener('click', () => { fonte = Math.max(14, fonte - 2); persistir(); });
$('#cfg-fonte-maior').addEventListener('click', () => { fonte = Math.min(34, fonte + 2); persistir(); });
$('#cfg-vel-menor').addEventListener('click', () => { velocidade = Math.max(1, velocidade - 1); persistir(); atualizarRolagem(); });
$('#cfg-vel-maior').addEventListener('click', () => { velocidade = Math.min(10, velocidade + 1); persistir(); atualizarRolagem(); });
$('#busca').addEventListener('input', renderLista);
$('#voltar').addEventListener('click', () => mostrarVisao(visao === 'ajuda' || visao === 'config' ? 'todas' : visao));
$('#aba-letra').addEventListener('click', () => { pararRolagem(); aba = 'letra'; renderDetalhe(); $('#d-texto').scrollTop = 0; });
$('#aba-cifra').addEventListener('click', () => { pararRolagem(); aba = 'cifra'; renderDetalhe(); $('#d-texto').scrollTop = 0; });
$('#rolagem-btn').addEventListener('click', () => {
  if (rolando) { pausado = true; pararRolagem(false); }
  else iniciarRolagem();
});
$('#vel-menor').addEventListener('click', () => { velocidade = Math.max(1, velocidade - 1); persistir(); atualizarRolagem(); });
$('#vel-maior').addEventListener('click', () => { velocidade = Math.min(10, velocidade + 1); persistir(); atualizarRolagem(); });
$('#rolagem-topo').addEventListener('click', () => {
  pararRolagem();
  $('#d-texto').scrollTo({ top: 0, behavior: 'smooth' });
});
document.addEventListener('pointerdown', (e) => {
  if (rolando && !e.target.closest('.rolagem')) { pausado = true; pararRolagem(false); }
});
document.addEventListener('visibilitychange', () => {
  if (rolando && document.visibilityState === 'visible') travarTela();
});
$('#d-favorito').addEventListener('click', () => {
  favoritos.has(atual.id) ? favoritos.delete(atual.id) : favoritos.add(atual.id);
  persistir(); renderDetalhe();
});
$('#d-evento').addEventListener('click', () => {
  evento = evento.includes(atual.id) ? evento.filter((id) => id !== atual.id) : [...evento, atual.id];
  persistir(); renderDetalhe();
});
$('#fonte-menor').addEventListener('click', () => { fonte = Math.max(14, fonte - 2); persistir(); renderDetalhe(); });
$('#fonte-maior').addEventListener('click', () => { fonte = Math.min(34, fonte + 2); persistir(); renderDetalhe(); });
let timerResize = null;
window.addEventListener('resize', () => {
  clearTimeout(timerResize);
  timerResize = setTimeout(() => {
    if (atual && aba === 'cifra' && !$('#detalhe').classList.contains('oculto')) renderDetalhe();
  }, 150);
});

let promptInstalacao = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  promptInstalacao = e;
  $('#btn-instalar').classList.remove('oculto');
});
$('#btn-instalar').addEventListener('click', async () => {
  if (!promptInstalacao) return;
  promptInstalacao.prompt();
  await promptInstalacao.userChoice;
  promptInstalacao = null;
  $('#btn-instalar').classList.add('oculto');
});

async function iniciar() {
  try {
    const resposta = await fetch('data/songs.json');
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    const dados = await resposta.json();
    musicas = dados.songs || [];
    musicas.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
    $('#resumo').textContent = `${musicas.length} músicas · samba e pagode · offline`;
    persistir();
    renderLista();
  } catch (erro) {
    $('#resumo').textContent = 'Não foi possível carregar o repertório.';
    $('#status').textContent = 'Confira a conexão na primeira abertura e tente de novo.';
    console.error(erro);
  }
}
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.error));
}
sincronizarConfig();
iniciar();
