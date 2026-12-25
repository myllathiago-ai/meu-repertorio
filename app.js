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

function persistir() {
  salvar('repertorio:favoritos', [...favoritos]);
  salvar('repertorio:evento', evento);
  salvar('repertorio:fonte', fonte);
  $('#qtd-evento').textContent = evento.length ? `(${evento.length})` : '';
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
  visao = nova;
  document.querySelectorAll('[data-visao]').forEach((b) => b.classList.toggle('ativo', b.dataset.visao === nova));
  $('#detalhe').classList.add('oculto');
  $('#visao-ajuda').classList.toggle('oculto', nova !== 'ajuda');
  $('#visao-lista').classList.toggle('oculto', nova === 'ajuda');
  if (nova !== 'ajuda') renderLista();
  window.scrollTo({ top: 0 });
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
  texto.textContent = aba === 'letra' ? (atual.fullLyrics || '') : (atual.chords || '');
  texto.className = aba === 'cifra' ? 'cifra' : '';
  texto.style.fontSize = `${fonte}px`;
}
function abrirMusica(id) {
  atual = porId(id);
  if (!atual) return;
  aba = 'letra';
  $('#visao-lista').classList.add('oculto');
  $('#visao-ajuda').classList.add('oculto');
  $('#detalhe').classList.remove('oculto');
  renderDetalhe();
  window.scrollTo({ top: 0 });
}

document.querySelectorAll('[data-visao]').forEach((b) => b.addEventListener('click', () => mostrarVisao(b.dataset.visao)));
$('#busca').addEventListener('input', renderLista);
$('#voltar').addEventListener('click', () => mostrarVisao(visao === 'ajuda' ? 'todas' : visao));
$('#aba-letra').addEventListener('click', () => { aba = 'letra'; renderDetalhe(); });
$('#aba-cifra').addEventListener('click', () => { aba = 'cifra'; renderDetalhe(); });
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
iniciar();
