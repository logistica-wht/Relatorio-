/* Interface do formulário. */
'use strict';
const SECOES = [
  ['Identificação', [['num', 'Informe de Contenedor Nº'], ['fecha', 'Fecha – data da carga (dd/mm/aaaa)']]],
  ['Contêiner e embarque', [['despacho', 'Despacho'], ['reserva', 'Numero de la Reserva'], ['agente', 'Agente de Carga'], ['almacen', 'Almacén de Contenedor'],
    ['contenedor', 'Contenedor'], ['tipo', 'Tipo'], ['tara', 'Tara'], ['lacre', 'Lacre'], ['inspector', 'Inspector Lacre'], ['pembarque', 'Puerto de Embarque'],
    ['pdesembarque', 'Puerto de Desembarque'], ['retirada', 'Retirada de Contenedor'], ['ptransferencia', 'Puerto de Transferencia'], ['full', 'Full Containers'],
    ['proforma', 'Proforma'], ['cliente', 'Cliente'], ['invoice', 'Invoice'], ['exportador', 'Exportador'], ['cidade', 'Cidad / Estado / País']]],
  ['Transporte e carregamento', [['transportista', 'Transportista'], ['orden', 'Ordem de Recojo'], ['placa1', 'Placa de la Carreta (1)'], ['placa2', 'Placa de la Carreta (2)'],
    ['conductor', 'Conductor'], ['asistente', 'Asistente'], ['compAsist', 'Compañía (asistente)'], ['conferente', 'Conferente'], ['compConf', 'Compañía (conferente)'],
    ['apilador', 'Apilador'], ['compApil', 'Compañía (apilador)'], ['ciudad2', 'Ciudad / Estado / País'], ['horaIni', 'Hora Início'], ['horaFim', 'Hora Termino']]]
];
const EMPRESA = 'Wheaton Brasil Vidros Ltda', LOCAL = 'São Bernardo do Campo – São Paulo - Brasil';
/* campos que o usuário sempre digita: nada é puxado dos arquivos */
const MANUAIS = ['num', 'tipo'];
const SEM_PREENCHIMENTO = ['despacho'];
const FIXOS = { exportador: EMPRESA, compConf: EMPRESA, compApil: EMPRESA, cidade: LOCAL, ciudad2: LOCAL };
const NOMES_ITEM = ['Factura Fiscal', 'Ítem', 'Cantidad', 'Embalaje', 'Volume', 'Peso Bruto', 'Valor R$'];
const $ = s => document.querySelector(s);
const el = (tag, attrs = {}, ...f) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v); e.append(...f); return e; };
let itens = [], fotos = [], editado = false;

function montarFormulario() {
  $('#campos').replaceChildren(...SECOES.map(([titulo, campos]) => el('fieldset', {}, el('legend', {}, titulo),
    el('div', { className: 'grade' }, ...campos.map(([k, rot]) => el('div', { className: 'campo', id: 'c-' + k },
      el('label', { htmlFor: 'f-' + k }, rot),
      el('input', { id: 'f-' + k, autocomplete: 'off', oninput: () => { editado = true; marcar(k, 'manual', 'digitado'); conferir(k); } }),
      el('small'), el('div', { className: 'opcoes' })))))));
}
function marcar(k, classe, texto) { const c = $('#c-' + k); c.dataset.st = classe; c.querySelector('small').textContent = texto; }
function conferir(k) {
  if (k !== 'contenedor') return;
  const v = $('#f-contenedor').value;
  if (v && containerValido(v) === false) marcar(k, 'alerta', 'atenção: dígito verificador do contêiner não confere');
}
function definir(k, valor, fonte, pri) {
  $('#f-' + k).value = valor;
  marcar(k, !valor ? 'vazio' : pri <= PRI.NOME ? 'padrao' : 'auto', !valor ? 'não encontrado – preencher' : 'origem: ' + fonte);
  conferir(k);
}
function preencher(res) {
  for (const [, campos] of SECOES) for (const [k] of campos) {
    let lista = res.campos[k] || [];
    /* a data da carga só vem do Check List ou do arquivo "dados": datas de nota, factura etc. não servem */
    if (k === 'fecha') lista = [...lista, ...(res.campos.fecha2 || [])].filter(c => c.pri >= PRI.CHECKLIST).sort((a, b) => b.pri - a.pri);
    if (!lista.length && FIXOS[k]) lista = [{ valor: FIXOS[k], fonte: 'padrão do modelo', pri: PRI.FIXO }];
    if (MANUAIS.includes(k) || SEM_PREENCHIMENTO.includes(k)) lista = [];
    definir(k, lista[0]?.valor || '', lista[0]?.fonte, lista[0]?.pri);
    if (MANUAIS.includes(k)) marcar(k, 'vazio', 'preenchimento manual');
    if (SEM_PREENCHIMENTO.includes(k)) marcar(k, '', 'fica em branco');
    if (k === 'fecha' && !lista.length) marcar(k, 'vazio', 'informe a data da carga');
    const op = $('#c-' + k + ' .opcoes');
    op.replaceChildren();
    if (lista.length > 1) {
      op.append(el('span', {}, 'Outras opções encontradas:'));
      for (const c of lista.slice(0, 5)) op.append(el('button', { type: 'button', title: c.fonte, onclick: () => { definir(k, c.valor, c.fonte, c.pri); editado = true; } }, c.valor));
    }
  }
  itens = res.itens.map(i => Object.fromEntries(COL_ITEM.map(k => [k, i[k] || ''])));
  while (itens.length < 1) itens.push({});
  desenharItens();
}
function desenharItens() {
  $('#itens').replaceChildren(
    el('thead', {}, el('tr', {}, ...NOMES_ITEM.map(n => el('th', {}, n)), el('th'))),
    el('tbody', {}, ...itens.map((it, i) => el('tr', {}, ...COL_ITEM.map((k, c) => el('td', {}, el('input', { value: it[k] || '', ariaLabel: NOMES_ITEM[c], oninput: e => { it[k] = e.target.value; editado = true; } }))),
      el('td', {}, el('button', { type: 'button', title: 'Remover linha', onclick: () => { itens.splice(i, 1); desenharItens(); } }, '✕'))))));
}

async function escolherPasta(files) {
  if (!files.length) return;
  if (editado && !confirm('Os dados já digitados serão substituídos pelos da nova pasta. Continuar?')) return;
  const st = $('#status');
  st.textContent = 'Lendo arquivos…';
  const { res, log } = await analisarPasta(files, (i, n, nome) => st.textContent = `Lendo ${i} de ${n}: ${nome}`);
  preencher(res); editado = false;
  const total = SECOES.flatMap(s => s[1]).filter(([k]) => $('#f-' + k).value).length, n = SECOES.flatMap(s => s[1]).length;
  st.textContent = `Pronto: ${total} de ${n} campos preenchidos e ${res.itens.length} linha(s) de itens. Confira antes de gerar.`;
  $('#log').replaceChildren(...log.map(l => el('li', { className: l.st }, `${l.nome} — ${l.msg}`)));
  $('#detalhes').hidden = false; $('#detalhes').open = log.some(l => l.st === 'nao');
}

/* ---------- fotos (sempre escolhidas manualmente) ---------- */
async function prepararFoto(origem, giro = 0) {
  const img = await createImageBitmap(origem, { imageOrientation: 'from-image' });
  const e = Math.min(1, 1600 / Math.max(img.width, img.height));
  const w = Math.round(img.width * e), h = Math.round(img.height * e), deitado = giro % 180 !== 0;
  const cv = el('canvas', { width: deitado ? h : w, height: deitado ? w : h }), g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
  g.translate(cv.width / 2, cv.height / 2); g.rotate(giro * Math.PI / 180); g.drawImage(img, -w / 2, -h / 2, w, h);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.85));
  return { origem, giro, nome: origem.name, w: cv.width, h: cv.height, bytes: new Uint8Array(await blob.arrayBuffer()), url: URL.createObjectURL(blob) };
}
async function adicionarFotos(files) {
  const falhas = [];
  for (const f of files) {
    $('#statusFotos').textContent = 'Carregando ' + f.name + '…';
    try { const p = await prepararFoto(f); p.origem = f; p.nome = f.name; fotos.push(p); desenharFotos(); }
    catch { falhas.push(f.name); }
  }
  desenharFotos();
  if (falhas.length) alert('Não foi possível abrir (use JPG ou PNG):\n' + falhas.join('\n'));
}
function desenharFotos() {
  const mover = (i, d) => { const j = i + d; if (j < 0 || j >= fotos.length) return; [fotos[i], fotos[j]] = [fotos[j], fotos[i]]; desenharFotos(); };
  $('#fotos').replaceChildren(...fotos.map((f, i) => el('figure', {},
    el('img', { src: f.url, alt: f.nome }),
    el('figcaption', {}, `${i + 1} · pág. ${(i / 6 | 0) + 1}`),
    el('div', {},
      el('button', { type: 'button', title: 'Mover para antes', onclick: () => mover(i, -1) }, '◀'),
      el('button', { type: 'button', title: 'Girar', onclick: async () => { const nome = f.nome; const n = await prepararFoto(f.origem, (f.giro + 90) % 360); n.nome = nome; URL.revokeObjectURL(f.url); fotos[fotos.indexOf(f)] = n; desenharFotos(); } }, '⟳'),
      el('button', { type: 'button', title: 'Mover para depois', onclick: () => mover(i, 1) }, '▶'),
      el('button', { type: 'button', title: 'Remover', onclick: () => { URL.revokeObjectURL(f.url); fotos.splice(fotos.indexOf(f), 1); desenharFotos(); } }, '✕')))));
  $('#statusFotos').textContent = fotos.length ? `${fotos.length} foto(s) em ${Math.ceil(fotos.length / 6)} página(s).` : 'Nenhuma foto selecionada.';
}

/* ---------- geração ---------- */
function coletar() {
  const d = Object.fromEntries(SECOES.flatMap(s => s[1]).map(([k]) => [k, $('#f-' + k).value.trim()]));
  d.fecha2 = d.fecha; /* a mesma data da carga vai no título e na tabela */
  return d;
}
function nomeArquivo(d, ext) {
  const limpa = s => s.replace(/[\\\/]/g, '.').replace(/[:*?"<>|]/g, '').trim();
  return `${limpa(d.num) || 'sn'}-Rel. Exportação - ${limpa(d.invoice) || 'sem invoice'}.${ext}`;
}
function baixar(blob, nome) { const a = el('a', { href: URL.createObjectURL(blob), download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
async function gerar(tipo) {
  const d = coletar(), linhas = itens.filter(i => COL_ITEM.some(k => i[k]));
  const faltam = [['num', 'Nº do informe'], ['fecha', 'Fecha'], ['contenedor', 'Contenedor'], ['lacre', 'Lacre'], ['invoice', 'Invoice']].filter(([k]) => !d[k]).map(x => x[1]);
  if (!fotos.length) faltam.push('Fotos');
  if (faltam.length && !confirm('Ainda estão em branco: ' + faltam.join(', ') + '.\nGerar assim mesmo?')) return;
  try {
    const blob = await { pdf: gerarPdf, pptx: gerarPptx, odp: gerarOdp }[tipo](d, linhas, fotos, $('#ampliar').checked);
    baixar(blob, nomeArquivo(d, tipo));
    $('#statusGerar').textContent = 'Relatório gerado: ' + nomeArquivo(d, tipo) + ' (veja a pasta Downloads).';
  } catch (e) { console.error(e); alert('Erro ao gerar o relatório: ' + e.message); }
}

montarFormulario(); preencher({ campos: {}, itens: [] }); desenharFotos();
$('#pasta').onchange = e => { escolherPasta(e.target.files); };
$('#arquivos').onchange = e => { escolherPasta(e.target.files); };
$('#inFotos').onchange = e => { adicionarFotos([...e.target.files]); e.target.value = ''; };
$('#addItem').onclick = () => { itens.push({}); desenharItens(); };
$('#gPdf').onclick = () => gerar('pdf');
$('#gPptx').onclick = () => gerar('pptx');
$('#gOdp').onclick = () => gerar('odp');
$('#limpar').onclick = () => { if (confirm('Limpar todos os campos e fotos?')) location.reload(); };
