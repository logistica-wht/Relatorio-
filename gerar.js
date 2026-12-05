/* Geração do relatório em PowerPoint (.pptx) e LibreOffice (.odp) a partir dos modelos originais. */
'use strict';
/* posição de cada campo: [tabela, linha, coluna] */
const CELULAS = {
  despacho: [0,0,1], reserva: [0,0,5], agente: [0,1,1], almacen: [0,1,5], contenedor: [0,2,1], tipo: [0,2,3], tara: [0,2,5],
  lacre: [0,3,1], inspector: [0,3,5], pembarque: [0,4,1], pdesembarque: [0,4,5], retirada: [0,5,1], ptransferencia: [0,5,5],
  full: [0,6,1], proforma: [0,6,5], cliente: [0,7,1], invoice: [0,7,5], exportador: [0,8,1], cidade: [0,8,5],
  transportista: [1,0,1], orden: [1,0,3], placa1: [1,1,1], placa2: [1,1,3], conductor: [1,2,1], asistente: [1,3,1], compAsist: [1,3,3],
  conferente: [1,4,1], compConf: [1,4,3], apilador: [1,5,1], compApil: [1,5,3], fecha2: [1,6,1], ciudad2: [1,6,3], horaIni: [1,7,1], horaFim: [1,7,3]
};
const COL_ITEM = ['nf', 'item', 'cantidad', 'embalaje', 'volume', 'peso', 'valor'];
const LINHAS_ITENS = 6;

/* a coluna "Tipo" é estreita: textos longos usam letra menor para não quebrar a linha */
const textoLongo = (t, l, c, v) => t === 0 && l === 2 && c === 3 && v.length > 12;
function celulasDoRelatorio(dados, itens, nFotos) {
  const l = Object.entries(CELULAS).map(([k, p]) => [p, dados[k] || '', false]);
  for (let r = 0; r < LINHAS_ITENS; r++) COL_ITEM.forEach((k, c) => l.push([[2, r + 1, c], itens[r]?.[k] || '', c !== 1]));
  l.push([[2, 8, 1], nFotos ? String(nFotos) : '', false]);
  return l;
}
const blocos = (a, n) => a.length ? Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n)) : [[]];

/* distribuição das fotos (em cm): 6 por página, igual ao modelo; 1 ou 2 sozinhas podem ser ampliadas */
function paginasDeFotos(fotos, ampliar) {
  const XS = [1.4, 9.92, 18.439], YS = [3.213, 11.275];
  return blocos(fotos, 6).filter(p => p.length).map(pag => {
    let caixas;
    if (ampliar && pag.length === 1) caixas = [[8, 3.5, 12, 14]];
    else if (ampliar && pag.length === 2) caixas = [[2.6, 4.2, 10.8, 13], [14.6, 4.2, 10.8, 13]];
    else caixas = pag.map((_, i) => [XS[i % 3], YS[i / 3 | 0], 8.113, 5.809]);
    return pag.map((f, i) => {
      const [x, y, w, h] = caixas[i], e = Math.min(w / f.w, h / f.h), lw = f.w * e, lh = f.h * e;
      return { foto: f, x: x + (w - lw) / 2, y: y + (h - lh) / 2, w: lw, h: lh };
    });
  });
}

const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const ser = d => new XMLSerializer().serializeToString(d);
const xmlDe = s => new DOMParser().parseFromString(s, 'application/xml');
const tituloA = d => 'Informe de Contenedor Nº ' + (d.num || '') + ' '.repeat(27) + 'Fecha';
const tituloB = d => ': ' + (d.fecha || '');

/* ---------- PowerPoint ---------- */
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NSDECL = `xmlns:a="${A}" xmlns:p="${P}" xmlns:r="${R}"`;

function textoCelulaPptx(doc, tc, valor, centro) {
  const p = tc.getElementsByTagNameNS(A, 'p')[0];
  const runs = [...p.getElementsByTagNameNS(A, 'r')];
  if (runs.length) {
    runs[0].getElementsByTagNameNS(A, 't')[0].textContent = valor;
    runs.slice(1).forEach(r => r.remove());
  } else if (valor) {
    const el = n => doc.createElementNS(A, 'a:' + n);
    const r = el('r'), pr = el('rPr'), fill = el('solidFill'), cor = el('srgbClr'), lat = el('latin'), t = el('t');
    pr.setAttribute('lang', 'pt-BR'); pr.setAttribute('sz', '1000'); pr.setAttribute('b', '0');
    cor.setAttribute('val', '000000'); fill.appendChild(cor); lat.setAttribute('typeface', 'Arial');
    pr.append(fill, lat); t.textContent = valor; r.append(pr, t);
    p.insertBefore(r, p.getElementsByTagNameNS(A, 'endParaRPr')[0] || null);
  }
  if (centro) {
    let pPr = p.getElementsByTagNameNS(A, 'pPr')[0];
    if (!pPr) { pPr = doc.createElementNS(A, 'a:pPr'); p.insertBefore(pPr, p.firstChild); }
    pPr.setAttribute('algn', 'ctr');
  }
}

async function gerarPptx(dados, itens, fotos, ampliar) {
  const zip = await JSZip.loadAsync(b64(MODELO_PPTX));
  const base = await zip.file('ppt/slides/slide1.xml').async('string');
  const relsBase = await zip.file('ppt/slides/_rels/slide1.xml.rels').async('string');
  const slides = [];
  for (const grupo of blocos(itens, LINHAS_ITENS)) {
    const doc = xmlDe(base);
    const titulo = [...doc.getElementsByTagNameNS(P, 'sp')][0].getElementsByTagNameNS(A, 't');
    titulo[0].textContent = tituloA(dados); titulo[1].textContent = tituloB(dados);
    const tabelas = [...doc.getElementsByTagNameNS(A, 'tbl')];
    for (const [[t, l, c], v, centro] of celulasDoRelatorio(dados, grupo, fotos.length)) {
      const tc = tabelas[t].getElementsByTagNameNS(A, 'tr')[l].getElementsByTagNameNS(A, 'tc')[c];
      textoCelulaPptx(doc, tc, v, centro);
      if (textoLongo(t, l, c, v)) for (const x of tc.getElementsByTagNameNS(A, 'rPr')) x.setAttribute('sz', '700');
    }
    /* cabeçalho da tabela de itens em preto, como no modelo original */
    for (const rpr of tabelas[2].getElementsByTagNameNS(A, 'tr')[0].getElementsByTagNameNS(A, 'rPr'))
      for (const cor of rpr.getElementsByTagNameNS(A, 'srgbClr')) cor.setAttribute('val', '000000');
    slides.push({ xml: ser(doc), rels: relsBase });
  }
  const emu = cm => Math.round(cm * 360000);
  let nf = 0;
  for (const pag of paginasDeFotos(fotos, ampliar)) {
    let rels = '<Relationship Id="rId1" Type="' + R + '/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>', formas = '';
    pag.forEach((c, i) => {
      nf++;
      zip.file(`ppt/media/foto${nf}.jpg`, c.foto.bytes);
      rels += `<Relationship Id="rId${i + 2}" Type="${R}/image" Target="../media/foto${nf}.jpg"/>`;
      formas += `<p:pic><p:nvPicPr><p:cNvPr id="${i + 2}" name="Foto ${nf}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId${i + 2}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${emu(c.x)}" y="${emu(c.y)}"/><a:ext cx="${emu(c.w)}" cy="${emu(c.h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
    });
    /* o layout em branco evita caixas de título vazias nas páginas de fotos */
    slides.push({
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld ${NSDECL}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${formas}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`,
      rels: `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels}</Relationships>`
    });
  }
  let tipos = await zip.file('[Content_Types].xml').async('string');
  let prels = await zip.file('ppt/_rels/presentation.xml.rels').async('string');
  let pres = await zip.file('ppt/presentation.xml').async('string');
  for (const n of Object.keys(zip.files)) if (/^ppt\/slides\/(_rels\/)?slide\d+\.xml(\.rels)?$/.test(n)) zip.remove(n);
  tipos = tipos.replace(/<Override PartName="\/ppt\/slides\/[^>]*\/>/g, '');
  prels = prels.replace(/<Relationship [^>]*Target="slides\/[^>]*\/>/g, '');
  let ids = '';
  slides.forEach((s, i) => {
    const n = i + 1;
    zip.file(`ppt/slides/slide${n}.xml`, s.xml); zip.file(`ppt/slides/_rels/slide${n}.xml.rels`, s.rels);
    tipos = tipos.replace('</Types>', `<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`);
    prels = prels.replace('</Relationships>', `<Relationship Id="rIdS${n}" Type="${R}/slide" Target="slides/slide${n}.xml"/></Relationships>`);
    ids += `<p:sldId id="${255 + n}" r:id="rIdS${n}"/>`;
  });
  pres = pres.replace(/<p:sldIdLst>.*?<\/p:sldIdLst>/s, `<p:sldIdLst>${ids}</p:sldIdLst>`);
  zip.file('[Content_Types].xml', tipos); zip.file('ppt/_rels/presentation.xml.rels', prels); zip.file('ppt/presentation.xml', pres);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}

/* ---------- ODP ---------- */
const NS = { draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0', table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0', text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0' };

async function gerarOdp(dados, itens, fotos, ampliar) {
  const zip = await JSZip.loadAsync(b64(MODELO_ODP));
  let content = await zip.file('content.xml').async('string');
  const estilos = '<style:style style:name="FPesq" style:family="paragraph"><style:paragraph-properties fo:text-align="start"/></style:style>' +
    '<style:style style:name="FPctr" style:family="paragraph"><style:paragraph-properties fo:text-align="center"/></style:style>' +
    '<style:style style:name="FPtxt" style:family="text"><style:text-properties fo:font-size="10pt" style:font-size-asian="10pt" style:font-size-complex="10pt" fo:font-weight="normal" fo:font-family="Arial"/></style:style>' +
    '<style:style style:name="FPmin" style:family="text"><style:text-properties fo:font-size="7pt" style:font-size-asian="7pt" style:font-size-complex="7pt" fo:font-family="Arial"/></style:style>' +
    '<style:style style:name="FPfoto" style:family="graphic"><style:graphic-properties draw:stroke="none" draw:fill="none"/></style:style>';
  content = content.replace('</office:automatic-styles>', estilos + '</office:automatic-styles>');
  const doc = xmlDe(content);
  const modelo = doc.getElementsByTagNameNS(NS.draw, 'page')[0], pai = modelo.parentNode, apos = modelo.nextSibling;
  const novas = [];
  for (const grupo of blocos(itens, LINHAS_ITENS)) {
    const pg = modelo.cloneNode(true);
    const spans = pg.getElementsByTagNameNS(NS.draw, 'text-box')[0].getElementsByTagNameNS(NS.text, 'span');
    spans[0].textContent = '';
    const esp = doc.createElementNS(NS.text, 'text:s'); esp.setAttributeNS(NS.text, 'text:c', '26');
    spans[0].append('Informe de Contenedor Nº ' + (dados.num || '') + ' ', esp, 'Fecha');
    spans[1].textContent = tituloB(dados);
    const tabelas = pg.getElementsByTagNameNS(NS.table, 'table');
    for (const [[t, l, c], v, centro] of celulasDoRelatorio(dados, grupo, fotos.length)) {
      const cel = tabelas[t].getElementsByTagNameNS(NS.table, 'table-row')[l].children[c];
      [...cel.getElementsByTagNameNS(NS.text, 'p')].forEach(p => p.remove());
      if (!v) continue;
      const p = doc.createElementNS(NS.text, 'text:p'), s = doc.createElementNS(NS.text, 'text:span');
      p.setAttributeNS(NS.text, 'text:style-name', centro ? 'FPctr' : 'FPesq'); s.setAttributeNS(NS.text, 'text:style-name', textoLongo(t, l, c, v) ? 'FPmin' : 'FPtxt');
      s.textContent = v; p.appendChild(s); cel.appendChild(p);
    }
    /* as miniaturas antigas das tabelas são descartadas */
    [...pg.getElementsByTagNameNS(NS.draw, 'image')].filter(i => /TablePreview/.test(i.getAttribute('xlink:href'))).forEach(i => i.remove());
    novas.push(pg);
  }
  let manifesto = await zip.file('META-INF/manifest.xml').async('string'), nf = 0;
  for (const pag of paginasDeFotos(fotos, ampliar)) {
    const pg = modelo.cloneNode(false);
    pg.removeAttribute('presentation:presentation-page-layout-name');
    for (const c of pag) {
      const nome = `Pictures/foto${++nf}.jpg`;
      zip.file(nome, c.foto.bytes);
      manifesto = manifesto.replace('</manifest:manifest>', `<manifest:file-entry manifest:full-path="${nome}" manifest:media-type="image/jpeg"/></manifest:manifest>`);
      const f = doc.createElementNS(NS.draw, 'draw:frame'), im = doc.createElementNS(NS.draw, 'draw:image');
      f.setAttributeNS(NS.draw, 'draw:style-name', 'FPfoto'); f.setAttributeNS(NS.draw, 'draw:layer', 'layout');
      for (const [k, v] of Object.entries({ x: c.x, y: c.y, width: c.w, height: c.h }))
        f.setAttributeNS('urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0', 'svg:' + k, v.toFixed(3) + 'cm');
      for (const [k, v] of Object.entries({ href: nome, type: 'simple', show: 'embed', actuate: 'onLoad' }))
        im.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:' + k, v);
      f.appendChild(im); pg.appendChild(f);
    }
    novas.push(pg);
  }
  novas.forEach((p, i) => { p.setAttributeNS(NS.draw, 'draw:name', 'page' + (i + 1)); pai.insertBefore(p, apos); });
  modelo.remove();
  const saida = new JSZip();
  saida.file('mimetype', 'application/vnd.oasis.opendocument.presentation', { compression: 'STORE' });
  for (const [n, f] of Object.entries(zip.files)) {
    if (n === 'mimetype' || f.dir || /TablePreview/.test(n)) continue;
    saida.file(n, n === 'content.xml' ? ser(doc) : n === 'META-INF/manifest.xml' ? manifesto.replace(/<manifest:file-entry [^>]*TablePreview[^>]*\/>/g, '') : await f.async('uint8array'));
  }
  return saida.generateAsync({ type: 'blob', compression: 'DEFLATE', mimeType: 'application/vnd.oasis.opendocument.presentation' });
}
