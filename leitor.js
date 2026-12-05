/* Leitura dos arquivos da pasta e extração automática dos campos. */
'use strict';
const PRI = { DADOS: 100, XML: 80, CHECKLIST: 85, LAYOUT: 70, ROTULO: 50, PADRAO_TEXTO: 30, NOME: 20, FIXO: 5 };

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[º°.]/g, '').replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').trim();

/* Rótulos aceitos (português, espanhol e inglês) */
const ROTULOS = {
  num: ['numero do informe', 'numero informe', 'informe n', 'numero do relatorio', 'relatorio n', 'informe de contenedor n'],
  fecha: ['fecha', 'data', 'data do carregamento', 'data carregamento', 'fecha de carga'],
  despacho: ['despacho', 'due', 'du-e', 'numero due', 'numero da due', 'despacho de exportacao'],
  reserva: ['numero de la reserva', 'numero da reserva', 'reserva', 'booking', 'booking number', 'booking n', 'booking no', 'numero booking'],
  agente: ['agente de carga', 'agente', 'freight forwarder', 'forwarder'],
  almacen: ['almacen de contenedor', 'armazem de container', 'armazem do container', 'terminal de retirada', 'depot', 'deposito do container'],
  contenedor: ['cntr', 'contenedor', 'container', 'conteiner', 'container n', 'container number', 'numero do container'],
  tipo: ['tipo', 'tipo de container', 'tipo do container', 'tipo contenedor', 'container type'],
  tara: ['tara', 'tara do container', 'tare'],
  lacre: ['lacre', 'lacres', 'numero do lacre', 'lacre armador', 'precinto', 'seal', 'seal number', 'seal no'],
  inspector: ['lacre inspetor', 'inspector lacre', 'inspetor lacre', 'inspetor do lacre', 'conferente do lacre'],
  pembarque: ['puerto de embarque', 'porto de embarque', 'porto de origem', 'port of loading', 'pol'],
  pdesembarque: ['puerto de desembarque', 'porto de desembarque', 'porto de destino', 'port of discharge', 'pod', 'puerto de destino'],
  retirada: ['retirada de contenedor', 'retirada do container', 'retirada de container', 'local de retirada'],
  ptransferencia: ['puerto de transferencia', 'porto de transferencia', 'porto de transbordo', 'transshipment port'],
  full: ['full containers', 'full container', 'entrega do cheio', 'terminal de entrega'],
  proforma: ['proforma numero', 'proforma', 'pro forma', 'proforma invoice', 'fatura proforma'],
  cliente: ['cliente', 'importador', 'consignee', 'customer', 'destinatario'],
  invoice: ['factura comercial', 'invoice', 'invoice n', 'invoice no', 'invoice number', 'fatura comercial', 'commercial invoice', 'factura comercial'],
  exportador: ['exportador', 'exporter', 'shipper'],
  cidade: ['cidad/estado/pais'],
  transportista: ['transportista', 'transportadora', 'carrier', 'empresa transportadora'],
  orden: ['ordem de recojo', 'orden de recojo', 'ordem de coleta', 'ordem coleta', 'ordem de carregamento', 'orden de recogida'],
  placa1: ['placa de la carreta', 'placa cavalo', 'placa do cavalo', 'placa caballo', 'placa do veiculo', 'placa veiculo', 'placa'],
  placa2: ['placa carreta', 'placa da carreta', 'placa do reboque', 'placa reboque'],
  conductor: ['conductor', 'motorista', 'driver', 'nome do motorista'],
  asistente: ['ajudantes', 'asistente', 'assistente', 'ajudante'],
  compAsist: ['empresa dos ajudantes', 'compania asistente', 'empresa do assistente'],
  conferente: ['conferente'],
  compConf: ['compania', 'compania conferente', 'empresa do conferente'],
  apilador: ['empilhador', 'apilador', 'empilhador', 'operador de empilhadeira'],
  compApil: ['compania apilador', 'empresa do empilhador'],
  fecha2: ['fecha operacion', 'data da operacao'],
  ciudad2: ['ciudad/estado/pais', 'cidade/estado/pais'],
  horaIni: ['inicio', 'hora inicio', 'inicio do carregamento', 'hora de inicio'],
  horaFim: ['termino', 'hora termino', 'hora termino', 'hora fim', 'hora final', 'termino do carregamento']
};
const MAPA = new Map();
for (const [k, l] of Object.entries(ROTULOS)) for (const r of l) MAPA.set(r, k);
const COLUNAS = {
  nf: ['factura fiscal', 'nota fiscal', 'nf', 'nf-e'],
  item: ['item', 'codigo', 'produto'],
  cantidad: ['cantidad', 'quantidade', 'qtd volumes', 'volumes', 'pallets'],
  embalaje: ['embalaje', 'embalagem', 'pecas', 'unidades'],
  volume: ['volume', 'cubagem', 'm3'],
  peso: ['peso bruto', 'gross weight'],
  valor: ['valor r$', 'valor', 'valor total']
};
const limpaRotulo = s => norm(s).replace(/\s*:\s*$/, '');
const OUTROS_ROTULOS = ['numero de ajudantes', 'pedido', 'tipo veiculo', 'nfs', 'fotos', 'obs'];
const ehRotulo = s => MAPA.has(limpaRotulo(s)) || OUTROS_ROTULOS.includes(limpaRotulo(s)) || /:\s*$/.test(s) || /^\*\*\*/.test(s);

/* ---------- conversão de cada formato em linhas de texto (colunas separadas por TAB) ---------- */
const parseXml = s => new DOMParser().parseFromString(s, 'application/xml');
const filhos = (el, nome) => [...el.getElementsByTagName('*')].filter(e => e.localName === nome);

function linhasOffice(doc, tagPar, tagLinha, tagCel, tagTexto) {
  const out = [], usados = new Set();
  const textoDe = p => tagTexto ? filhos(p, tagTexto).map(t => t.textContent).join('') : p.textContent;
  for (const e of doc.getElementsByTagName('*')) {
    if (e.localName === tagLinha) {
      const cels = [...e.children].filter(c => c.localName === tagCel || c.localName === 'covered-table-cell');
      out.push(cels.map(c => filhos(c, tagPar).map(p => { usados.add(p); return textoDe(p); }).join(' ')).join('\t'));
    } else if (e.localName === tagPar && !usados.has(e)) out.push(textoDe(e));
  }
  return out;
}

async function lerXlsx(zip) {
  const sst = [];
  const f = zip.file('xl/sharedStrings.xml');
  if (f) for (const si of filhos(parseXml(await f.async('string')), 'si'))
    sst.push(filhos(si, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join(''));
  const estilos = [];
  const st = zip.file('xl/styles.xml');
  if (st) {
    const d = parseXml(await st.async('string'));
    const custom = {};
    for (const n of filhos(d, 'numFmt')) custom[n.getAttribute('numFmtId')] = n.getAttribute('formatCode');
    const xfs = filhos(d, 'cellXfs')[0];
    if (xfs) for (const x of filhos(xfs, 'xf')) {
      const id = +x.getAttribute('numFmtId'), c = (custom[id] || '').replace(/"[^"]*"|\[[^\]]*\]/g, '');
      estilos.push((id >= 14 && id <= 17) || /[dy]/i.test(c) ? 'data' : (id >= 18 && id <= 21) || /h/i.test(c) ? 'hora' : '');
    }
  }
  const out = [];
  const nomes = Object.keys(zip.files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort();
  for (const n of nomes) {
    for (const row of filhos(parseXml(await zip.file(n).async('string')), 'row')) {
      const cels = [];
      for (const c of filhos(row, 'c')) {
        const col = [...(c.getAttribute('r') || 'A').replace(/\d/g, '')].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
        const t = c.getAttribute('t'), v = filhos(c, 'v')[0]?.textContent ?? '';
        let val = t === 's' ? sst[+v] : t === 'inlineStr' ? filhos(c, 't').map(x => x.textContent).join('') : v;
        const tipo = estilos[+c.getAttribute('s')];
        if ((!t || t === 'n') && v !== '' && tipo === 'data' && +v > 1) val = new Date(Math.round((+v - 25569) * 864e5)).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
        else if ((!t || t === 'n') && v !== '' && tipo === 'hora') { const m = Math.round((+v % 1) * 1440); val = String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
        while (cels.length < col) cels.push('');
        cels[col] = String(val ?? '').replace(/[\t\n]+/g, ' ');
      }
      out.push(cels.join('\t'));
    }
  }
  return out;
}

async function lerPdf(buf) {
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: true }).promise;
  const out = [], segs = [];
  for (let p = 1; p <= Math.min(pdf.numPages, 30); p++) {
    const tc = await (await pdf.getPage(p)).getTextContent();
    const linhas = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      let l = linhas.find(l => Math.abs(l.y - y) < 3);
      if (!l) linhas.push(l = { y, itens: [] });
      l.itens.push({ x, w: it.width, s: it.str, h: it.height || 10 });
    }
    linhas.sort((a, b) => b.y - a.y);
    for (const l of linhas) {
      l.itens.sort((a, b) => a.x - b.x);
      let s = '', fim = null, seg = null;
      for (const i of l.itens) {
        if (fim !== null) s += i.x - fim > i.h * 1.2 ? '\t' : i.x - fim > 1 ? ' ' : '';
        if (!seg || i.x - fim > i.h * 1.2) segs.push(seg = { t: i.s, x0: i.x, x1: i.x + i.w, y: l.y - p * 10000 });
        else { seg.t += (i.x - fim > 1 ? ' ' : '') + i.s; seg.x1 = i.x + i.w; }
        s += i.s; fim = i.x + i.w;
      }
      out.push(s);
    }
  }
  await pdf.loadingTask.destroy();
  return { linhas: out, segs };
}

function decodifica(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
  catch { return new TextDecoder('windows-1252').decode(buf); }
}

async function lerArquivo(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  const buf = await file.arrayBuffer();
  if (ext === 'pdf') return await lerPdf(buf);
  if (['txt', 'csv', 'eml', 'tsv'].includes(ext)) {
    let l = decodifica(buf).split(/\r?\n/);
    if (ext === 'csv') l = l.map(x => x.split(/;|\t/).map(c => c.replace(/^"|"$/g, '')).join('\t'));
    return { linhas: l };
  }
  if (ext === 'xml') {
    const doc = parseXml(decodifica(buf));
    if (filhos(doc, 'infNFe').length) return { nfe: doc };
    return { linhas: [...doc.getElementsByTagName('*')].filter(e => !e.children.length).map(e => e.localName + ': ' + e.textContent) };
  }
  if (['xlsx', 'xlsm', 'docx', 'odt', 'ods', 'odp', 'pptx'].includes(ext)) {
    const zip = await JSZip.loadAsync(buf);
    if (ext.startsWith('xls')) return { linhas: await lerXlsx(zip) };
    if (ext === 'docx') return { linhas: linhasOffice(parseXml(await zip.file('word/document.xml').async('string')), 'p', 'tr', 'tc', 't') };
    if (ext === 'pptx') {
      let l = [];
      for (const n of Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort())
        l = l.concat(linhasOffice(parseXml(await zip.file(n).async('string')), 'p', 'tr', 'tc', 't'));
      return { linhas: l };
    }
    return { linhas: linhasOffice(parseXml(await zip.file('content.xml').async('string')), 'p', 'table-row', 'table-cell', null) };
  }
  return null;
}

/* ---------- formatação ---------- */
const fmtNum = (v, casas = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas || 3 });
function digitoContainer(c) { // ISO 6346
  const val = ch => { if (/\d/.test(ch)) return +ch; let v = 10; for (let k = 65; k < ch.charCodeAt(0); k++) { v++; if (v % 11 === 0) v++; } return v; };
  return [...c.slice(0, 10)].reduce((s, ch, i) => s + val(ch) * 2 ** i, 0) % 11 % 10;
}
const RE_CONT = /\b([A-Z]{3}U)[\s-]?(\d{3})[.\s]?(\d{3})[\s\-\/]?(\d)\b/g;
const containerValido = v => { const c = String(v).toUpperCase().replace(/[^A-Z0-9]/g, ''); return /^[A-Z]{4}\d{7}$/.test(c) ? digitoContainer(c) === +c[10] : null; };

/* ---------- extração ---------- */
function novoResultado() { return { campos: {}, itens: [], extras: null }; }
function propor(res, campo, valor, fonte, pri) {
  valor = String(valor ?? '').replace(/\s+/g, ' ').trim().replace(/^[:\-–]\s*/, '');
  if (!valor || valor.length > 90 || /^[_\-.:\/x ]+$/i.test(valor)) return;
  if (['fecha', 'fecha2'].includes(campo)) { const m = valor.match(/\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/); if (!m) return; valor = m[1].padStart(2, '0') + '/' + m[2].padStart(2, '0') + '/' + (m[3].length === 2 ? '20' + m[3] : m[3]); }
  if (['horaIni', 'horaFim'].includes(campo)) { const m = valor.match(/\b([01]?\d|2[0-3])\s*[:hH]\s*([0-5]\d)\b/); if (!m) return; valor = m[1].padStart(2, '0') + ':' + m[2]; }
  if (campo === 'contenedor') { RE_CONT.lastIndex = 0; const m = RE_CONT.exec(valor.toUpperCase()); if (!m) return; valor = `${m[1]}-${m[2]}.${m[3]}-${m[4]}`; }
  if (campo.startsWith('placa')) { const m = valor.toUpperCase().match(/\b[A-Z]{3}[\s-]?\d[A-Z0-9]\d{2}\b/); if (!m) return; valor = m[0].replace(/\s/, '-'); }
  if (campo === 'invoice') valor = valor.replace(/^(\d{2})[.\-](\d{3,4})$/, '$1/$2');
  if (campo === 'num') { const m = valor.match(/^\d{1,5}/); if (!m) return; valor = m[0]; }
  if (['invoice', 'proforma', 'lacre', 'despacho', 'reserva'].includes(campo) && !/\d/.test(valor)) return;
  const l = res.campos[campo] || (res.campos[campo] = []);
  const igual = l.find(c => norm(c.valor).replace(/[^a-z0-9]/g, '') === norm(valor).replace(/[^a-z0-9]/g, ''));
  if (igual) { if (pri > igual.pri) Object.assign(igual, { valor, fonte, pri }); }
  else l.push({ valor, fonte, pri });
  l.sort((a, b) => b.pri - a.pri);
}

function extrairLinhas(res, linhas, fonte, ehDados) {
  const pri = ehDados === true ? PRI.DADOS : ehDados || PRI.ROTULO;
  const vistos = {};
  const alvo = (campo, rotulo) => {
    const n = (vistos[rotulo] = (vistos[rotulo] || 0) + 1);
    if (rotulo === 'placa de la carreta' || rotulo === 'placa') return n === 1 ? 'placa1' : 'placa2';
    if (rotulo === 'compania') return ['compAsist', 'compConf', 'compApil'][(n - 1) % 3];
    return campo;
  };
  let cols = null;
  linhas.forEach(linha => {
    const seg = linha.split(/\t| {3,}/).map(s => s.trim());
    /* tabela de itens */
    const cab = seg.map(s => Object.keys(COLUNAS).find(k => COLUNAS[k].includes(limpaRotulo(s))));
    if (cab.includes('nf') && cab.includes('item')) { cols = cab; return; }
    if (cols) {
      const it = {};
      seg.forEach((s, i) => { if (cols[i] && s) it[cols[i]] = s; });
      if (it.item && /\d/.test(it.nf || it.item) && !ehRotulo(it.nf || '')) { res.itens.push({ ...it, fonte, pri }); return; }
      if (seg.some(s => s)) cols = null;
    }
    /* rótulo: valor */
    for (let i = 0; i < seg.length; i++) {
      const s = seg[i]; if (!s) continue;
      const inteiro = limpaRotulo(s);
      if (MAPA.has(inteiro)) {
        const campo = alvo(MAPA.get(inteiro), inteiro);
        let j = i + 1; while (j < seg.length && !seg[j]) j++;
        const prox = seg[j];
        const temDoisPontos = /:\s*$/.test(s);
        if (prox && !ehRotulo(prox) && (temDoisPontos || ehDados === true || seg.length <= 12)) propor(res, campo, prox.replace(/^:\s*/, ''), fonte, pri);
        continue;
      }
      const partes = [...s.matchAll(/([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .\/\-º°]{0,32}?)\s*[:=]\s*/g)];
      partes.forEach((m, k) => {
        let rot = limpaRotulo(m[1]), ini = rot.split(' ');
        while (ini.length > 1 && !MAPA.has(ini.join(' '))) ini.shift();
        rot = ini.join(' ');
        if (!MAPA.has(rot)) return;
        const fim = k + 1 < partes.length ? partes[k + 1].index : s.length;
        let valor = s.slice(m.index + m[0].length, fim);
        if (!valor.trim() && k === partes.length - 1) valor = seg[i + 1] && !ehRotulo(seg[i + 1]) ? seg[i + 1] : '';
        propor(res, alvo(MAPA.get(rot), rot), valor, fonte, pri);
      });
    }
  });
  /* padrões reconhecidos mesmo sem rótulo */
  const texto = linhas.join('\n'), TU = texto.toUpperCase();
  const t = texto.match(/Informe de Contenedor N[º°o]?\s*(\d+)/i); if (t) propor(res, 'num', t[1], fonte, pri);
  for (const m of TU.matchAll(RE_CONT)) { const v = m[0]; propor(res, 'contenedor', v, fonte, containerValido(v) ? PRI.PADRAO_TEXTO + 5 : PRI.PADRAO_TEXTO - 5); }
  for (const m of TU.matchAll(/\b\d{2}BR\d{9}-?\d\b/g)) propor(res, 'despacho', m[0], fonte, PRI.PADRAO_TEXTO);
  for (const m of TU.matchAll(/\bF-\d{2,5}\/20\d{2}\b/g)) propor(res, 'proforma', m[0], fonte, PRI.PADRAO_TEXTO);
  for (const m of TU.matchAll(/\bHL[A-Z]\d{7}\b/g)) propor(res, 'lacre', m[0], fonte, PRI.PADRAO_TEXTO);
}

function extrairNFe(res, doc, fonte) {
  const um = (el, ...cam) => { let e = el; for (const n of cam) { if (!e) return ''; e = filhos(e, n)[0]; } return e ? e.textContent.trim() : ''; };
  for (const nf of filhos(doc, 'infNFe')) {
    const n = um(nf, 'ide', 'nNF'), transp = filhos(nf, 'transp')[0];
    const p = (c, v) => propor(res, c, v, fonte, PRI.XML);
    p('cliente', um(nf, 'dest', 'xNome'));
    p('pembarque', um(nf, 'exporta', 'xLocExporta'));
    let qVol = 0, peso = 0;
    if (transp) {
      p('transportista', um(transp, 'transporta', 'xNome'));
      p('placa1', um(transp, 'veicTransp', 'placa'));
      p('placa2', um(transp, 'reboque', 'placa'));
      for (const v of filhos(transp, 'vol')) { qVol += +um(v, 'qVol') || 0; peso += +um(v, 'pesoB') || 0; }
      for (const l of filhos(transp, 'nLacre')) p('lacre', l.textContent);
      p('contenedor', um(transp, 'vagao') || um(transp, 'balsa'));
    }
    const obs = [um(nf, 'infAdic', 'infCpl'), um(nf, 'infAdic', 'infAdFisco')].join(' ; ');
    if (obs.length > 3) {
      const tmp = novoResultado();
      extrairLinhas(tmp, obs.split(/\s*[;|]\s*|\s+-\s+/), fonte, false);
      for (const [c, l] of Object.entries(tmp.campos)) if (c !== 'fecha') l.forEach(x => propor(res, c, x.valor, fonte + ' (obs.)', x.pri + 10));
    }
    const prods = new Map();
    for (const d of filhos(nf, 'det')) {
      const cod = um(d, 'prod', 'cProd'), a = prods.get(cod) || { q: 0, v: 0 };
      a.q += +um(d, 'prod', 'qCom') || 0; a.v += +um(d, 'prod', 'vProd') || 0; prods.set(cod, a);
    }
    const total = +um(nf, 'total', 'ICMSTot', 'vNF') || 0;
    let i = 0;
    for (const [cod, a] of prods) {
      res.itens.push({ nf: n, item: cod, embalaje: fmtNum(a.q), cantidad: i === 0 && qVol ? fmtNum(qVol) : '', peso: i === 0 && peso ? fmtNum(Math.round(peso)) : '',
        valor: fmtNum(prods.size === 1 && total ? total : a.v, 2), volume: '', fonte, pri: PRI.XML });
      i++;
    }
  }
}

function consolidarItens(itens) {
  const porNf = new Map();
  for (const it of itens) {
    const k = String(it.nf || '').replace(/\D/g, '').replace(/^0+/, '') || it.item;
    const g = porNf.get(k);
    if (!g || it.pri > g.pri) porNf.set(k, { pri: it.pri, fonte: it.fonte, l: [it] });
    else if (it.pri === g.pri && it.fonte === g.fonte) g.l.push(it);
  }
  return [...porNf.values()].flatMap(g => g.l).sort((a, b) => String(a.nf).localeCompare(String(b.nf), 'pt-BR', { numeric: true }));
}

async function analisarPasta(files, progresso) {
  const res = novoResultado(), log = [];
  const lista = [...files].filter(f => !/^(~\$|\.)/.test(f.name));
  let i = 0;
  for (const f of lista) {
    progresso?.(++i, lista.length, f.name);
    const nome = f.webkitRelativePath || f.name;
    if (/\.(jpe?g|png|heic|webp|gif|bmp)$/i.test(f.name)) { log.push({ nome, st: 'foto', msg: 'imagem – escolha manualmente na etapa de fotos' }); continue; }
    try {
      if (f.size > 25e6) throw new Error('arquivo maior que 25 MB');
      const r = await lerArquivo(f);
      if (!r) { log.push({ nome, st: 'nao', msg: 'formato não suportado' }); continue; }
      const antes = JSON.stringify(res).length;
      if (r.nfe) extrairNFe(res, r.nfe, f.name);
      else if (!r.linhas.join('').trim()) { log.push({ nome, st: 'nao', msg: 'sem texto (provavelmente documento escaneado)' }); continue; }
      else if (!(r.segs && extrairLayout(res, r, f.name))) extrairLinhas(res, r.linhas, f.name, /^dados/i.test(f.name) ? true : /check.?list/i.test(f.name) ? PRI.CHECKLIST : false);
      log.push(JSON.stringify(res).length > antes ? { nome, st: 'ok', msg: 'dados encontrados' } : { nome, st: 'vazio', msg: 'lido, sem dados reconhecidos' });
    } catch (e) { log.push({ nome, st: 'nao', msg: 'erro: ' + e.message }); }
  }
  /* pistas no nome da pasta e dos arquivos */
  for (const f of lista) {
    const nome = f.webkitRelativePath || f.name;
    const m = nome.match(/(?:^|\/)(\d{1,4})\s*-\s*Rel[^\/]*?(\d{2})[.\-_](\d{3,4})/i);
    if (m) { propor(res, 'num', m[1], 'nome do arquivo', PRI.NOME); propor(res, 'invoice', m[2] + '/' + m[3], 'nome do arquivo', PRI.NOME); }
  }
  res.itens = completarItens(consolidarItens(res.itens), res.extras);
  return { res, log };
}
