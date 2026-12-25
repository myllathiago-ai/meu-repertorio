'use strict';
const $ = (s) => document.querySelector(s);
const normalizar = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ler = (chave, padrao) => { try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; } };
const salvar = (chave, valor) => localStorage.setItem(chave, JSON.stringify(valor));

let musicas = [];
let visao = 'evento';
let atual = null;
let aba = 'letra';
let favoritos = new Set(ler('repertorio:favoritos', []));
let listas = ler('repertorio:listas', null);
if (!Array.isArray(listas) || !listas.length) {
  listas = [{ id: 'evento', nome: 'Lista do evento', musicas: ler('repertorio:evento', []) }];
}
listas.forEach((l) => {
  if (!Array.isArray(l.itens)) l.itens = (l.musicas || []).map((id) => ({ tipo: 'musica', id }));
  l.musicas = l.itens.flatMap((i) => i.tipo === 'musica' ? [i.id] : i.tipo === 'potpourri' ? i.musicas : []);
});
let listaAtivaId = ler('repertorio:lista-ativa', listas[0].id);
if (!listas.some((l) => l.id === listaAtivaId)) listaAtivaId = listas[0].id;
const listaAtiva = () => listas.find((l) => l.id === listaAtivaId) || listas[0];
let repertorioAberto = false;
let eventos = ler('repertorio:eventos', []);
let eventoAbertoId = null;
const TIPOS_EVENTO = ['Casamento', 'Festa', 'Aniversário', 'Bar', 'Casa noturna', 'Praia', 'Velório', 'Corporativo', 'Formatura', 'Igreja', 'Outro'];
const INSTRUMENTOS = ['Voz', 'Violão', 'Cavaquinho', 'Percussão', 'Pandeiro', 'Repique', 'Tantã', 'Surdo', 'Bateria', 'Baixo', 'Teclado', 'Guitarra', 'Banjo', 'Sax', 'Trompete', 'Trombone', 'Flauta', 'Outro'];
let editandoRoteiro = false;
let visualizacao = ler('repertorio:visualizacao', 'lista') === 'grade' ? 'grade' : 'lista';
let ordenacao = ler('repertorio:ordenacao', 'musica') === 'artista' ? 'artista' : 'musica';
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
  listas.forEach((l) => { l.musicas = l.itens.flatMap((i) => i.tipo === 'musica' ? [i.id] : i.tipo === 'potpourri' ? i.musicas : []); });
  salvar('repertorio:listas', listas);
  salvar('repertorio:lista-ativa', listaAtivaId);
  salvar('repertorio:evento', listas[0].musicas);
  salvar('repertorio:visualizacao', visualizacao);
  salvar('repertorio:ordenacao', ordenacao);
  salvar('repertorio:eventos', eventos);
  salvar('repertorio:fonte', fonte);
  salvar('repertorio:velocidade', velocidade);
  salvar('repertorio:nome', nomeUsuario);
  salvar('repertorio:tema', tema);
  salvar('repertorio:aba-padrao', abaPadrao);
  $('#qtd-evento').textContent = listas.length > 1 ? `(${listas.length})` : (listaAtiva().musicas.length ? `(${listaAtiva().musicas.length})` : '');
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
  document.querySelectorAll('[data-visualizacao]').forEach((b) => b.classList.toggle('ativo', b.dataset.visualizacao === visualizacao));
  document.querySelectorAll('[data-ordenacao]').forEach((b) => b.classList.toggle('ativo', b.dataset.ordenacao === ordenacao));
}
function porId(id) { return musicas.find((m) => m.id === id); }

function filtradas() {
  let base = musicas;
  if (visao === 'favoritos') base = base.filter((m) => favoritos.has(m.id));
  if (visao === 'evento') base = listaAtiva().musicas.map(porId).filter(Boolean);
  else if (ordenacao === 'artista') base = [...base].sort((a, b) => (a.artist || '').localeCompare(b.artist || '', 'pt-BR') || a.title.localeCompare(b.title, 'pt-BR'));
  const termo = normalizar($('#busca').value.trim());
  if (!termo) return base;
  return base.filter((m) => normalizar(`${m.title} ${m.artist}`).includes(termo));
}

function renderSeletorListas() {
  $('#seletor-listas').classList.toggle('oculto', visao !== 'evento');
  $('#visualizacao').classList.toggle('oculto', visao === 'evento');
  $('#repertorios-lista').classList.toggle('oculto', repertorioAberto);
  $('#roteiro-topo').classList.toggle('oculto', !repertorioAberto);
  $('#roteiro-nome').textContent = listaAtiva().nome;
  $('#roteiro-acoes').classList.toggle('oculto', !editandoRoteiro);
  $('#roteiro-editar').textContent = editandoRoteiro ? '✓ Pronto' : '✏️ Editar';
  const ul = $('#lista-repertorios');
  ul.innerHTML = '';
  const termo = normalizar($('#busca').value.trim());
  listas
    .filter((l) => !termo || normalizar(l.nome).includes(termo))
    .forEach((l) => {
      const li = document.createElement('li');
      li.className = 'item';
      const abrir = document.createElement('button');
      abrir.type = 'button'; abrir.className = 'abrir';
      const titulo = document.createElement('strong');
      titulo.textContent = l.nome;
      const sub = document.createElement('small');
      const falas = l.itens.filter((i) => i.tipo === 'texto').length;
      const pots = l.itens.filter((i) => i.tipo === 'potpourri').length;
      sub.textContent = [
        `${l.musicas.length} música(s)`,
        falas ? `${falas} fala(s)` : '',
        pots ? `${pots} pot-pourri(s)` : '',
      ].filter(Boolean).join(' · ');
      abrir.append(titulo, sub);
      abrir.addEventListener('click', () => {
        listaAtivaId = l.id;
        repertorioAberto = true;
        editandoRoteiro = false;
        $('#busca').value = '';
        persistir(); renderLista();
        window.scrollTo({ top: 0 });
      });
      const seta = document.createElement('span');
      seta.className = 'tom'; seta.textContent = '›';
      li.append(abrir, seta);
      ul.append(li);
    });
  $('#lista-excluir').disabled = listas.length <= 1;
}
function renderRoteiro() {
  const lista = $('#lista');
  lista.className = 'lista roteiro';
  lista.innerHTML = '';
  const termo = normalizar($('#busca').value.trim());
  const todos = listaAtiva().itens;
  const qtdMusicas = todos.reduce((n, i) => n + (i.tipo === 'musica' ? 1 : i.tipo === 'potpourri' ? i.musicas.length : 0), 0);
  $('#status').textContent = '';
  const vazio = $('#vazio');
  vazio.classList.toggle('oculto', todos.length > 0);
  vazio.textContent = `“${listaAtiva().nome}” está vazio. Adicione músicas abrindo cada uma, e falas pelo botão “💬 Fala / descontração”.`;
  let numero = 0;
  todos.forEach((item, indiceReal) => {
    if (item.tipo === 'musica') {
      const m = porId(item.id);
      if (!m) return;
      numero += 1;
      if (termo && !normalizar(`${m.title} ${m.artist}`).includes(termo)) return;
      const li = document.createElement('li');
      li.className = 'item';
      const abrir = document.createElement('button');
      abrir.type = 'button'; abrir.className = 'abrir';
      const titulo = document.createElement('strong');
      titulo.textContent = `${numero}. ${m.title}`;
      const sub = document.createElement('small');
      sub.textContent = [m.artist, (m.lyricsStart || '').split('\n')[0]].filter(Boolean).join(' · ');
      abrir.append(titulo, sub);
      abrir.addEventListener('click', () => abrirMusica(m.id));
      const tom = document.createElement('span');
      tom.className = 'tom'; tom.textContent = m.musicalKey || '—'; tom.title = 'Tom';
      li.append(abrir, tom);
      if (editandoRoteiro) li.append(botoesOrdem(indiceReal, todos.length, m.title));
      lista.append(li);
    } else if (item.tipo === 'potpourri') {
      numero += 1;
      const songs = item.musicas.map(porId).filter(Boolean);
      if (termo && !normalizar(`${item.nome || ''} ${songs.map((m) => `${m.title} ${m.artist}`).join(' ')}`).includes(termo)) return;
      const li = document.createElement('li');
      li.className = 'item potpourri';
      const bloco = document.createElement('div');
      bloco.className = 'abrir';
      const rotulo = document.createElement('span');
      rotulo.className = 'fala-rotulo'; rotulo.textContent = '🎶 Pot-pourri';
      const titulo = document.createElement('strong');
      titulo.textContent = `${numero}. ${item.nome || 'Pot-pourri'}`;
      bloco.append(rotulo, titulo);
      const sublista = document.createElement('div');
      sublista.className = 'pot-musicas';
      songs.forEach((m, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = `${i + 1}. ${m.title} · ${m.artist} · tom ${m.musicalKey || '—'}`;
        b.addEventListener('click', () => abrirMusica(m.id));
        sublista.append(b);
      });
      const editar = document.createElement('button');
      editar.type = 'button';
      editar.textContent = '✏️ Editar pot-pourri';
      editar.addEventListener('click', () => abrirPotpourri(indiceReal));
      if (editandoRoteiro) sublista.append(editar);
      bloco.append(sublista);
      li.append(bloco);
      if (editandoRoteiro) li.append(botoesOrdem(indiceReal, todos.length, 'pot-pourri'));
      lista.append(li);
    } else {
      if (termo && !normalizar(item.texto).includes(termo)) return;
      const li = document.createElement('li');
      li.className = 'item fala';
      const abrir = document.createElement('button');
      abrir.type = 'button'; abrir.className = 'abrir';
      const rotulo = document.createElement('span');
      rotulo.className = 'fala-rotulo'; rotulo.textContent = '💬 Fala / descontração';
      const texto = document.createElement('strong');
      texto.textContent = item.texto;
      const dica = document.createElement('small');
      dica.textContent = editandoRoteiro ? 'Toque para editar' : '';
      abrir.append(rotulo, texto, dica);
      abrir.addEventListener('click', () => {
        if (!editandoRoteiro) return;
        pedirTexto({ titulo: 'Editar fala / descontração', valor: item.texto }, (novo) => {
          if (!novo) return;
          item.texto = novo;
          persistir(); renderLista();
        });
      });
      li.append(abrir);
      if (editandoRoteiro) li.append(botoesOrdem(indiceReal, todos.length, 'fala'));
      lista.append(li);
    }
  });
}
function renderLista() {
  renderSeletorListas();
  if (visao === 'evento') {
    if (repertorioAberto) { renderRoteiro(); return; }
    $('#lista').innerHTML = '';
    $('#status').textContent = `${listas.length} repertório(s). Toque em um para abrir o roteiro.`;
    $('#vazio').classList.add('oculto');
    return;
  }
  const lista = $('#lista');
  lista.className = visualizacao === 'grade' ? 'lista grade' : 'lista';
  const itens = filtradas();
  lista.innerHTML = '';
  $('#status').textContent = `${itens.length} de ${musicas.length} música(s).`;
  const vazio = $('#vazio');
  vazio.classList.toggle('oculto', itens.length > 0);
  vazio.textContent = visao === 'favoritos'
    ? 'Nenhum favorito ainda. Abra uma música e toque em “Favoritar”.'
    : 'Nenhuma música encontrada para essa busca.';

  itens.forEach((m, indice) => {
    const li = document.createElement('li');
    li.className = 'item';
    const abrir = document.createElement('button');
    abrir.type = 'button';
    abrir.className = 'abrir';
    const titulo = document.createElement('strong');
    titulo.textContent = m.title;
    const sub = document.createElement('small');
    sub.textContent = [m.artist, (m.lyricsStart || '').split('\n')[0]].filter(Boolean).join(' · ');
    abrir.append(titulo, sub);
    abrir.addEventListener('click', () => abrirMusica(m.id));
    const tom = document.createElement('span');
    tom.className = 'tom';
    tom.textContent = m.musicalKey || '—';
    tom.title = 'Tom';
    li.append(abrir, tom);

    lista.append(li);
  });
}
function mover(indice, delta) {
  const itensLista = listaAtiva().itens;
  const destino = indice + delta;
  if (destino < 0 || destino >= itensLista.length) return;
  [itensLista[indice], itensLista[destino]] = [itensLista[destino], itensLista[indice]];
  persistir(); renderLista();
}
function botoesOrdem(indiceReal, total, rotulo) {
  const ordem = document.createElement('div');
  ordem.className = 'ordem';
  const subir = document.createElement('button');
  subir.type = 'button'; subir.textContent = '↑'; subir.setAttribute('aria-label', `Subir ${rotulo}`);
  subir.disabled = indiceReal === 0;
  subir.addEventListener('click', () => mover(indiceReal, -1));
  const descer = document.createElement('button');
  descer.type = 'button'; descer.textContent = '↓'; descer.setAttribute('aria-label', `Descer ${rotulo}`);
  descer.disabled = indiceReal === total - 1;
  descer.addEventListener('click', () => mover(indiceReal, 1));
  const remover = document.createElement('button');
  remover.type = 'button'; remover.textContent = '✕'; remover.className = 'remover';
  remover.setAttribute('aria-label', `Remover ${rotulo} do repertório`);
  remover.addEventListener('click', () => {
    listaAtiva().itens.splice(indiceReal, 1);
    persistir(); renderLista();
  });
  ordem.append(subir, descer, remover);
  return ordem;
}

function formatarData(iso) {
  if (!iso) return '';
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}
function renderEventos() {
  const aberto = eventos.find((e) => e.id === eventoAbertoId);
  $('#eventos-lista').classList.toggle('oculto', !!aberto);
  $('#evento-detalhe').classList.toggle('oculto', !aberto);
  if (aberto) {
    $('#ev-titulo').textContent = aberto.nome || aberto.tipo || 'Evento';
    const info = $('#ev-info');
    info.innerHTML = '';
    [aberto.tipo, formatarData(aberto.data), aberto.hora, aberto.local,
     (aberto.encontroLocal || aberto.encontroHora)
       ? `📍 Encontro: ${[aberto.encontroLocal, aberto.encontroHora && `às ${aberto.encontroHora}`].filter(Boolean).join(' ')}`
       : '',
     aberto.obs]
      .filter(Boolean)
      .forEach((texto) => {
        const span = document.createElement('span');
        span.textContent = texto;
        info.append(span);
      });
    const rep = listas.find((l) => l.id === aberto.repertorioId);
    const botaoRep = $('#ev-repertorio');
    botaoRep.classList.toggle('oculto', !rep);
    if (rep) botaoRep.innerHTML = `🎶 Repertório: <strong></strong> ›`;
    if (rep) botaoRep.querySelector('strong').textContent = rep.nome;
    const ul = $('#ev-componentes');
    ul.innerHTML = '';
    (aberto.componentes || []).forEach((c, i) => {
      const li = document.createElement('li');
      li.className = 'item';
      const bloco = document.createElement('div');
      bloco.className = 'abrir';
      const nome = document.createElement('strong');
      nome.textContent = `${i + 1}. ${c.nome || 'Sem nome'}`;
      bloco.append(nome);
      const inst = document.createElement('span');
      inst.className = 'tom';
      inst.textContent = c.instrumento || '—';
      li.append(bloco, inst);
      ul.append(li);
    });
    if (!(aberto.componentes || []).length) {
      const li = document.createElement('li');
      li.className = 'item';
      li.textContent = 'Nenhum componente cadastrado.';
      ul.append(li);
    }
    return;
  }
  const ordenados = [...eventos].sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999'));
  $('#eventos-status').textContent = `${eventos.length} evento(s). Toque em um para abrir.`;
  $('#eventos-vazio').classList.toggle('oculto', eventos.length > 0);
  const ul = $('#lista-eventos');
  ul.innerHTML = '';
  ordenados.forEach((e) => {
    const li = document.createElement('li');
    li.className = 'item';
    const abrir = document.createElement('button');
    abrir.type = 'button'; abrir.className = 'abrir';
    const titulo = document.createElement('strong');
    titulo.textContent = e.nome || e.tipo || 'Evento';
    const sub = document.createElement('small');
    sub.textContent = [e.tipo, formatarData(e.data), e.hora, e.local, `${(e.componentes || []).length} componente(s)`]
      .filter(Boolean).join(' · ');
    abrir.append(titulo, sub);
    abrir.addEventListener('click', () => { eventoAbertoId = e.id; renderEventos(); window.scrollTo({ top: 0 }); });
    const seta = document.createElement('span');
    seta.className = 'tom'; seta.textContent = '›';
    li.append(abrir, seta);
    ul.append(li);
  });
}
let eventoEditandoId = null;
function preencherOpcoes(select, opcoes, valor) {
  select.innerHTML = '';
  opcoes.forEach((op) => {
    const o = document.createElement('option');
    o.value = op; o.textContent = op;
    select.append(o);
  });
  if (valor && opcoes.includes(valor)) select.value = valor;
}
function renderComponentesForm(valores = []) {
  const total = Math.min(30, Math.max(0, Number($('#me-total').value) || 0));
  const caixa = $('#me-componentes');
  const atuais = [...caixa.querySelectorAll('.me-componente')].map((linha) => ({
    nome: linha.querySelector('input').value,
    instrumento: linha.querySelector('select').value,
  }));
  caixa.innerHTML = '';
  for (let i = 0; i < total; i += 1) {
    const valor = valores[i] || atuais[i] || {};
    const linha = document.createElement('div');
    linha.className = 'me-componente';
    const nome = document.createElement('input');
    nome.type = 'text'; nome.maxLength = 40;
    nome.placeholder = `Nome do componente ${i + 1}`;
    nome.value = valor.nome || '';
    const instrumento = document.createElement('select');
    instrumento.setAttribute('aria-label', `Instrumento do componente ${i + 1}`);
    preencherOpcoes(instrumento, INSTRUMENTOS, valor.instrumento);
    linha.append(nome, instrumento);
    caixa.append(linha);
  }
}
function abrirFormEvento(evento = null) {
  eventoEditandoId = evento?.id || null;
  $('#me-titulo').textContent = evento ? 'Editar evento' : 'Novo evento';
  $('#me-nome').value = evento?.nome || '';
  preencherOpcoes($('#me-tipo'), TIPOS_EVENTO, evento?.tipo);
  const selRep = $('#me-repertorio');
  selRep.innerHTML = '';
  const nenhum = document.createElement('option');
  nenhum.value = ''; nenhum.textContent = 'Nenhum';
  selRep.append(nenhum);
  listas.forEach((l) => {
    const o = document.createElement('option');
    o.value = l.id; o.textContent = l.nome;
    selRep.append(o);
  });
  selRep.value = evento?.repertorioId || '';
  $('#me-data').value = evento?.data || '';
  $('#me-hora').value = evento?.hora || '';
  $('#me-local').value = evento?.local || '';
  $('#me-encontro-local').value = evento?.encontroLocal || '';
  $('#me-encontro-hora').value = evento?.encontroHora || '';
  $('#me-obs').value = evento?.obs || '';
  $('#me-total').value = (evento?.componentes || []).length;
  $('#me-erro').textContent = '';
  $('#me-excluir').classList.toggle('oculto', !evento);
  $('#me-componentes').innerHTML = '';
  renderComponentesForm(evento?.componentes || []);
  $('#modal-evento').classList.remove('oculto');
}
function mostrarVisao(nova) {
  pararRolagem();
  visao = nova;
  $('#busca-caixa').classList.toggle('oculto', nova === 'evento' || nova === 'eventos');
  if (nova === 'evento') { repertorioAberto = false; $('#busca').value = ''; }
  document.querySelectorAll('[data-visao]').forEach((b) => b.classList.toggle('ativo', b.dataset.visao === nova));
  $('#detalhe').classList.add('oculto');
  $('#visao-ajuda').classList.toggle('oculto', nova !== 'ajuda');
  $('#visao-config').classList.toggle('oculto', nova !== 'config');
  $('#visao-eventos').classList.toggle('oculto', nova !== 'eventos');
  $('#visao-lista').classList.toggle('oculto', nova === 'ajuda' || nova === 'config' || nova === 'eventos');
  if (nova === 'eventos') { eventoAbertoId = null; renderEventos(); }
  else if (nova !== 'ajuda' && nova !== 'config') renderLista();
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
  const pixelsPorSegundo = 5 * Math.pow(1.45, velocidade - 1);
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
  $('#d-ouvir').href = `https://www.youtube.com/results?search_query=${encodeURIComponent(`${atual.title} ${atual.artist || ''}`.trim())}`;
  $('#d-intro').textContent = atual.introChord ? `Intro: ${atual.introChord}` : '';
  $('#d-favorito').textContent = favoritos.has(atual.id) ? '★' : '☆';
  $('#d-favorito').title = favoritos.has(atual.id) ? 'Remover dos favoritos' : 'Favoritar';
  const seletor = $('#d-lista-select');
  seletor.innerHTML = '';
  listas.forEach((l) => {
    const op = document.createElement('option');
    op.value = l.id; op.textContent = l.nome;
    seletor.append(op);
  });
  seletor.value = listaAtivaId;
  $('#d-evento').textContent = listaAtiva().musicas.includes(atual.id) ? '✓ Remover' : '＋ Adicionar';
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
document.querySelectorAll('[data-visualizacao]').forEach((b) => b.addEventListener('click', () => { visualizacao = b.dataset.visualizacao; persistir(); renderLista(); }));
document.querySelectorAll('[data-ordenacao]').forEach((b) => b.addEventListener('click', () => { ordenacao = b.dataset.ordenacao; persistir(); renderLista(); }));

// --- Backup (exportar/importar) ---
// <<backup-logica>>
const CHAVES_BACKUP = [
  'repertorio:favoritos', 'repertorio:listas', 'repertorio:lista-ativa', 'repertorio:evento',
  'repertorio:eventos', 'repertorio:visualizacao', 'repertorio:ordenacao', 'repertorio:fonte',
  'repertorio:velocidade', 'repertorio:nome', 'repertorio:tema', 'repertorio:aba-padrao',
];
const CHAVES_LISTA = ['repertorio:favoritos', 'repertorio:listas', 'repertorio:evento', 'repertorio:eventos'];
function montarBackup(storage, agora = new Date()) {
  const dados = {};
  CHAVES_BACKUP.forEach((chave) => {
    const bruto = storage.getItem(chave);
    if (bruto === null || bruto === undefined) return;
    try { dados[chave] = JSON.parse(bruto); } catch { dados[chave] = bruto; }
  });
  return { app: 'meu-repertorio', tipo: 'backup', versao: 1, exportadoEm: agora.toISOString(), dados };
}
function validarBackup(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('O arquivo não é um backup válido.');
  if (obj.app !== 'meu-repertorio' || obj.tipo !== 'backup') throw new Error('Este arquivo não é um backup do Meu Repertório.');
  if (!obj.dados || typeof obj.dados !== 'object' || Array.isArray(obj.dados)) throw new Error('O backup está sem dados.');
  const chaves = Object.keys(obj.dados);
  if (!chaves.length) throw new Error('O backup está vazio.');
  const desconhecidas = chaves.filter((c) => !CHAVES_BACKUP.includes(c));
  if (desconhecidas.length) throw new Error('O backup contém dados que não são do Meu Repertório.');
  CHAVES_LISTA.forEach((c) => {
    if (c in obj.dados && !Array.isArray(obj.dados[c])) throw new Error('O backup está danificado (lista inválida).');
  });
  return obj.dados;
}
function aplicarBackup(storage, dados) {
  CHAVES_BACKUP.forEach((chave) => storage.removeItem(chave));
  Object.entries(dados).forEach(([chave, valor]) => storage.setItem(chave, JSON.stringify(valor)));
}
// <</backup-logica>>
function statusBackup(texto) { $('#cfg-backup-status').textContent = texto; }
$('#cfg-backup-exportar').addEventListener('click', () => {
  persistir();
  const backup = montarBackup(localStorage);
  const data = backup.exportadoEm.slice(0, 10);
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `meu-repertorio-backup-${data}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  statusBackup('Backup exportado. Guarde o arquivo num lugar seguro (ex.: Google Drive ou WhatsApp para você mesmo).');
});
$('#cfg-backup-importar').addEventListener('click', () => $('#cfg-backup-arquivo').click());
$('#cfg-backup-arquivo').addEventListener('change', async (e) => {
  const arquivo = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!arquivo) return;
  let backup;
  let dados;
  try {
    backup = JSON.parse(await arquivo.text());
    dados = validarBackup(backup);
  } catch (erro) {
    statusBackup('');
    pedirTexto({
      titulo: '⚠️ Não deu para importar',
      descricao: `${erro.message || 'Arquivo inválido.'} Nada foi apagado — seus dados continuam como estão.`,
      rotuloSalvar: 'Entendi',
      semCampo: true,
    }, () => {});
    return;
  }
  const qtdRepertorios = Array.isArray(dados['repertorio:listas']) ? dados['repertorio:listas'].length : 0;
  const qtdEventos = Array.isArray(dados['repertorio:eventos']) ? dados['repertorio:eventos'].length : 0;
  const qtdFavoritos = Array.isArray(dados['repertorio:favoritos']) ? dados['repertorio:favoritos'].length : 0;
  const quando = backup.exportadoEm ? new Date(backup.exportadoEm).toLocaleString('pt-BR') : 'data desconhecida';
  pedirTexto({
    titulo: 'Importar backup?',
    descricao: `Backup exportado em ${quando}, com ${qtdRepertorios} repertório(s), ${qtdEventos} evento(s) e ${qtdFavoritos} favorito(s). Importar substitui os repertórios, eventos, favoritos e configurações atuais deste aparelho.`,
    rotuloSalvar: 'Importar e substituir',
    semCampo: true,
  }, () => {
    aplicarBackup(localStorage, dados);
    statusBackup('Backup importado. Recarregando…');
    location.reload();
  });
});
let mtCallback = null;
function pedirTexto({ titulo, descricao = '', valor = '', placeholder = '', rotuloSalvar = 'Salvar', semCampo = false }, callback) {
  $('#mt-titulo').textContent = titulo;
  $('#mt-descricao').textContent = descricao;
  const campo = $('#mt-campo');
  campo.value = valor;
  campo.placeholder = placeholder;
  campo.classList.toggle('oculto', semCampo);
  $('#mt-salvar').textContent = rotuloSalvar;
  mtCallback = callback;
  $('#modal-texto').classList.remove('oculto');
  if (!semCampo) campo.focus();
}
$('#mt-cancelar').addEventListener('click', () => $('#modal-texto').classList.add('oculto'));
$('#modal-texto').addEventListener('click', (e) => {
  if (e.target.id === 'modal-texto') e.target.classList.add('oculto');
});
$('#mt-salvar').addEventListener('click', () => {
  const valor = $('#mt-campo').value.trim();
  $('#modal-texto').classList.add('oculto');
  if (mtCallback) mtCallback(valor);
});
$('#mt-campo').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('#mt-salvar').click();
});
$('#lista-nova').addEventListener('click', () => {
  pedirTexto({ titulo: 'Novo repertório', placeholder: 'Ex.: Show Itupeva, 1ª parte, Resenha…' }, (nome) => {
    if (!nome) return;
    const nova = { id: `lista-${Date.now()}`, nome, musicas: [], itens: [] };
    listas.push(nova);
    listaAtivaId = nova.id;
    repertorioAberto = true;
    editandoRoteiro = true;
    persistir(); renderLista();
  });
});
$('#roteiro-editar').addEventListener('click', () => {
  editandoRoteiro = !editandoRoteiro;
  renderLista();
});
$('#voltar-repertorios').addEventListener('click', () => {
  repertorioAberto = false;
  editandoRoteiro = false;
  $('#busca').value = '';
  renderLista();
  window.scrollTo({ top: 0 });
});
$('#lista-renomear').addEventListener('click', () => {
  pedirTexto({ titulo: 'Renomear repertório', valor: listaAtiva().nome }, (nome) => {
    if (!nome) return;
    listaAtiva().nome = nome;
    persistir(); renderLista();
  });
});
let potSelecionadas = [];
let potEditando = null;
function renderPotLista() {
  const termo = normalizar($('#pot-busca').value.trim());
  const ul = $('#pot-lista');
  ul.innerHTML = '';
  musicas
    .filter((m) => !termo || normalizar(`${m.title} ${m.artist}`).includes(termo))
    .forEach((m) => {
      const li = document.createElement('li');
      const rotulo = document.createElement('label');
      const caixa = document.createElement('input');
      caixa.type = 'checkbox';
      caixa.checked = potSelecionadas.includes(m.id);
      caixa.addEventListener('change', () => {
        potSelecionadas = caixa.checked
          ? [...potSelecionadas, m.id]
          : potSelecionadas.filter((id) => id !== m.id);
        renderPotSelecionadas();
      });
      const texto = document.createElement('span');
      texto.textContent = m.title;
      const sub = document.createElement('small');
      sub.textContent = `${m.artist} · tom ${m.musicalKey || '—'}`;
      texto.append(sub);
      rotulo.append(caixa, texto);
      li.append(rotulo);
      ul.append(li);
    });
  renderPotSelecionadas();
}
function renderPotSelecionadas() {
  const nomes = potSelecionadas.map((id) => porId(id)?.title).filter(Boolean);
  $('#pot-selecionadas').textContent = nomes.length
    ? `Selecionadas (${nomes.length}): ${nomes.join(' → ')}`
    : 'Nenhuma música selecionada ainda.';
}
function abrirPotpourri(indice = null) {
  potEditando = indice;
  const item = indice !== null ? listaAtiva().itens[indice] : null;
  potSelecionadas = item ? [...item.musicas] : [];
  $('#pot-nome').value = item?.nome || '';
  $('#pot-busca').value = '';
  $('#modal-potpourri').classList.remove('oculto');
  renderPotLista();
}
$('#lista-potpourri').addEventListener('click', () => abrirPotpourri());
$('#pot-busca').addEventListener('input', renderPotLista);
$('#pot-cancelar').addEventListener('click', () => $('#modal-potpourri').classList.add('oculto'));
$('#modal-potpourri').addEventListener('click', (e) => {
  if (e.target.id === 'modal-potpourri') e.target.classList.add('oculto');
});
$('#pot-salvar').addEventListener('click', () => {
  if (potSelecionadas.length < 2) { $('#pot-selecionadas').textContent = 'Escolha pelo menos 2 músicas para o pot-pourri.'; return; }
  const item = { tipo: 'potpourri', nome: $('#pot-nome').value.trim(), musicas: [...potSelecionadas] };
  if (potEditando !== null) listaAtiva().itens[potEditando] = item;
  else listaAtiva().itens.push(item);
  $('#modal-potpourri').classList.add('oculto');
  persistir(); renderLista();
});
function codificarRepertorio(l) {
  const dados = {
    nome: l.nome,
    itens: l.itens.map((i) => i.tipo === 'musica'
      ? { t: 'm', id: i.id }
      : i.tipo === 'potpourri'
        ? { t: 'p', nome: i.nome || '', musicas: i.musicas }
        : { t: 'f', texto: i.texto }),
  };
  const bytes = new TextEncoder().encode(JSON.stringify(dados));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decodificarRepertorio(codigo) {
  const b64 = codigo.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
$('#lista-compartilhar').addEventListener('click', () => {
  const l = listaAtiva();
  const link = `${location.origin}${location.pathname}?rep=${codificarRepertorio(l)}`;
  $('#comp-link').value = link;
  $('#comp-status').textContent = `Repertório “${l.nome}” · ${l.musicas.length} música(s) no roteiro.`;
  $('#comp-enviar').classList.toggle('oculto', !navigator.share);
  $('#modal-compartilhar').classList.remove('oculto');
});
$('#comp-fechar').addEventListener('click', () => $('#modal-compartilhar').classList.add('oculto'));
$('#modal-compartilhar').addEventListener('click', (e) => {
  if (e.target.id === 'modal-compartilhar') e.target.classList.add('oculto');
});
$('#comp-copiar').addEventListener('click', async () => {
  const campo = $('#comp-link');
  try {
    await navigator.clipboard.writeText(campo.value);
    $('#comp-status').textContent = 'Link copiado. É só colar no WhatsApp e enviar.';
  } catch {
    campo.select();
    $('#comp-status').textContent = 'Selecione o link acima e copie manualmente.';
  }
});
$('#comp-enviar').addEventListener('click', async () => {
  try {
    await navigator.share({ title: `Repertório ${listaAtiva().nome}`, text: `Roteiro do repertório “${listaAtiva().nome}”`, url: $('#comp-link').value });
  } catch { /* pessoa cancelou o compartilhamento */ }
});
function verificarRepertorioRecebido() {
  const codigo = new URLSearchParams(location.search).get('rep');
  if (!codigo) return;
  let dados;
  try { dados = decodificarRepertorio(codigo); } catch { return; }
  if (!dados || !Array.isArray(dados.itens)) return;
  const itens = [];
  dados.itens.slice(0, 200).forEach((i) => {
    if (i.t === 'm' && porId(i.id)) itens.push({ tipo: 'musica', id: i.id });
    else if (i.t === 'f' && typeof i.texto === 'string' && i.texto.trim()) itens.push({ tipo: 'texto', texto: i.texto.slice(0, 300) });
    else if (i.t === 'p' && Array.isArray(i.musicas)) {
      const songs = i.musicas.filter((id) => porId(id)).slice(0, 20);
      if (songs.length >= 2) itens.push({ tipo: 'potpourri', nome: String(i.nome || '').slice(0, 60), musicas: songs });
    }
  });
  if (!itens.length) return;
  const nome = String(dados.nome || 'Repertório recebido').slice(0, 60);
  const qtd = itens.reduce((n, i) => n + (i.tipo === 'musica' ? 1 : i.tipo === 'potpourri' ? i.musicas.length : 0), 0);
  pedirTexto({
    titulo: '🎁 Repertório recebido',
    descricao: `Você recebeu “${nome}”, com ${qtd} música(s) no roteiro. Quer salvar uma cópia nos seus repertórios?`,
    rotuloSalvar: 'Salvar cópia',
    semCampo: true,
  }, () => {
    const nova = { id: `lista-${Date.now()}`, nome, musicas: [], itens };
    listas.push(nova);
    listaAtivaId = nova.id;
    persistir();
    mostrarVisao('evento');
    repertorioAberto = true;
    editandoRoteiro = false;
    renderLista();
  });
  history.replaceState(null, '', location.pathname);
}
$('#evento-novo').addEventListener('click', () => abrirFormEvento());
$('#voltar-eventos').addEventListener('click', () => { eventoAbertoId = null; renderEventos(); window.scrollTo({ top: 0 }); });
$('#ev-repertorio').addEventListener('click', () => {
  const aberto = eventos.find((e) => e.id === eventoAbertoId);
  if (!aberto?.repertorioId) return;
  listaAtivaId = aberto.repertorioId;
  mostrarVisao('evento');
  repertorioAberto = true;
  editandoRoteiro = false;
  persistir(); renderLista();
});
$('#ev-editar').addEventListener('click', () => abrirFormEvento(eventos.find((e) => e.id === eventoAbertoId)));
$('#me-total').addEventListener('input', () => renderComponentesForm());
$('#me-cancelar').addEventListener('click', () => $('#modal-evento').classList.add('oculto'));
$('#modal-evento').addEventListener('click', (e) => {
  if (e.target.id === 'modal-evento') e.target.classList.add('oculto');
});
$('#me-salvar').addEventListener('click', () => {
  const nome = $('#me-nome').value.trim();
  const tipo = $('#me-tipo').value;
  if (!nome && !tipo) { $('#me-erro').textContent = 'Dê um nome ao evento ou escolha o tipo.'; return; }
  const componentes = [...document.querySelectorAll('#me-componentes .me-componente')].map((linha) => ({
    nome: linha.querySelector('input').value.trim(),
    instrumento: linha.querySelector('select').value,
  }));
  const dados = {
    nome, tipo,
    data: $('#me-data').value,
    hora: $('#me-hora').value,
    local: $('#me-local').value.trim(),
    encontroLocal: $('#me-encontro-local').value.trim(),
    encontroHora: $('#me-encontro-hora').value,
    obs: $('#me-obs').value.trim(),
    repertorioId: $('#me-repertorio').value || null,
    componentes,
  };
  if (eventoEditandoId) {
    const alvo = eventos.find((e) => e.id === eventoEditandoId);
    Object.assign(alvo, dados);
    eventoAbertoId = alvo.id;
  } else {
    const novo = { id: `evento-${Date.now()}`, ...dados };
    eventos.push(novo);
    eventoAbertoId = novo.id;
  }
  $('#modal-evento').classList.add('oculto');
  persistir(); renderEventos();
});
$('#me-excluir').addEventListener('click', () => {
  $('#modal-evento').classList.add('oculto');
  pedirTexto({
    titulo: 'Excluir este evento?',
    descricao: 'Ele sai da lista de eventos deste aparelho.',
    rotuloSalvar: 'Excluir',
    semCampo: true,
  }, () => {
    eventos = eventos.filter((e) => e.id !== eventoEditandoId);
    eventoAbertoId = null;
    persistir(); renderEventos();
  });
});
$('#lista-fala').addEventListener('click', () => {
  pedirTexto({
    titulo: '💬 Fala / descontração',
    descricao: 'Entra no roteiro entre as músicas, na ordem do show.',
    placeholder: 'Ex.: apresentar a banda, brincadeira com o público, intervalo…',
  }, (texto) => {
    if (!texto) return;
    listaAtiva().itens.push({ tipo: 'texto', texto });
    persistir(); renderLista();
  });
});
$('#lista-excluir').addEventListener('click', () => {
  if (listas.length <= 1) return;
  pedirTexto({
    titulo: `Excluir “${listaAtiva().nome}”?`,
    descricao: 'As músicas continuam no app, só sai esta lista.',
    rotuloSalvar: 'Excluir',
    semCampo: true,
  }, () => {
    listas = listas.filter((l) => l.id !== listaAtivaId);
    listaAtivaId = listas[0].id;
    repertorioAberto = false;
    persistir(); renderLista();
  });
});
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
  if (rolando && !e.target.closest('.rolagem') && !e.target.closest('.fonte')) { pausado = true; pararRolagem(false); }
});
document.addEventListener('visibilitychange', () => {
  if (rolando && document.visibilityState === 'visible') travarTela();
});
$('#d-favorito').addEventListener('click', () => {
  favoritos.has(atual.id) ? favoritos.delete(atual.id) : favoritos.add(atual.id);
  persistir(); renderDetalhe();
});
$('#d-lista-select').addEventListener('change', (e) => { listaAtivaId = e.target.value; persistir(); renderDetalhe(); });
$('#d-evento').addEventListener('click', () => {
  const l = listaAtiva();
  if (l.itens.some((i) => i.tipo === 'musica' && i.id === atual.id)) {
    l.itens = l.itens.filter((i) => !(i.tipo === 'musica' && i.id === atual.id));
  } else {
    l.itens.push({ tipo: 'musica', id: atual.id });
  }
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
    $('#busca-caixa').classList.toggle('oculto', visao === 'evento');
    persistir();
    renderLista();
    verificarRepertorioRecebido();
  } catch (erro) {
    $('#status').textContent = 'Não foi possível carregar o repertório.';
    $('#status').textContent = 'Confira a conexão na primeira abertura e tente de novo.';
    console.error(erro);
  }
}
if ('serviceWorker' in navigator) {
  const tinhaControlador = !!navigator.serviceWorker.controller;
  let recarregando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!tinhaControlador || recarregando) return;
    recarregando = true;
    window.location.reload();
  });
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(console.error));
}
sincronizarConfig();
iniciar();
