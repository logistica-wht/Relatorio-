/* Leitura específica dos documentos do embarque: DANFE, Factura Comercial e Ordem de Coleta.
   Usa a posição do texto na página, porque nesses PDFs o valor fica abaixo ou ao lado do rótulo. */
'use strict';
function localizador(segs) {
  const achar = (re, n = 0) => segs.filter(s => re.test(s.t.trim())).sort((a, b) => b.y - a.y || a.x0 - b.x0)[n];
  const naLinha = L => segs.filter(s => s !== L && Math.abs(s.y - L.y) < 4 && s.x0 > L.x0).sort((a, b) => a.x0 - b.x0);
  return {
    achar,
    abaixo(re, dy = 20, n = 0, ok = null) { // valor dentro da coluna que começa no rótulo (ok: filtro opcional do valor)
      const L = achar(re, n); if (!L) return '';
      const limite = naLinha(L)[0]?.x0 ?? Infinity;
      const c = segs.filter(s => s.y < L.y - 3 && L.y - s.y < dy && (s.x0 + s.x1) / 2 > L.x0 - 8 && (s.x0 + s.x1) / 2 < limite - 2).sort((a, b) => b.y - a.y || a.x0 - b.x0);
      return (ok ? c.find(x => ok.test(x.t.trim())) : c[0])?.t.trim() || '';
    },
    direita(re, n = 0) { const L = achar(re, n); return L ? (naLinha(L)[0]?.t.trim() || '') : ''; },
    linha(L, tol = 4) { return segs.filter(s => Math.abs(s.y - L.y) < tol).sort((a, b) => a.x0 - b.x0).map(s => s.t).join(' '); }
  };
}
const numBR = v => { const m = String(v).match(/\d[\d.]*(,\d+)?/); return m ? Number(m[0].replace(/\./g, '').replace(',', '.')) : 0; };
const fmtSe = (v, casas) => numBR(v) ? fmtNum(numBR(v), casas) : '';

function extrairLayout(res, { linhas, segs }, fonte) {
  const texto = linhas.join('\n'), q = localizador(segs);
  const p = (c, v, pri = PRI.LAYOUT) => propor(res, c, v, fonte, pri);
  const due = () => { for (const m of texto.toUpperCase().matchAll(/\b\d{2}BR\d{9}-?\d\b/g)) p('despacho', m[0]); };

  if (/DANFE/.test(texto) && /CHAVE DE ACESSO/i.test(texto)) {
    /* o PDF pode ter várias notas (e uma nota pode ocupar mais de uma página): agrupa as páginas pela chave de acesso */
    const paginaDe = s => Math.ceil(-s.y / 10000);
    const textoPagina = ss => { let r = '', ant = null; for (const s of [...ss].sort((a, b) => b.y - a.y || a.x0 - b.x0)) { r += (ant === null ? '' : Math.abs(s.y - ant) < 4 ? ' ' : '\n') + s.t; ant = s.y; } return r; };
    const porPagina = new Map();
    for (const s of segs) { const n = paginaDe(s); if (!porPagina.has(n)) porPagina.set(n, []); porPagina.get(n).push(s); }
    const notas = new Map(); let atual = null;
    for (const [, ss] of [...porPagina].sort((a, b) => a[0] - b[0])) {
      const chave = (textoPagina(ss).match(/(?:\d{4}[ \t]*){11}/)?.[0] || '').replace(/\s/g, '');
      const nf = chave.length === 44 ? String(+chave.slice(25, 34)) : atual;
      if (nf === null || nf === undefined) continue;
      atual = nf;
      if (!notas.has(nf)) notas.set(nf, []);
      notas.get(nf).push(ss);
    }
    if (!notas.size) notas.set('', [segs]);
    const UNIDADE = /\s\d{4}\s+[A-Za-zçÇ²³]{1,5}\s+([\d.]+,\d{2,4})\s+[\d.]+,\d+\s+[\d.]+,\d{2}/;
    for (const [nf, paginas] of notas) {
      const q1 = localizador(paginas[0]);
      const pegar = (re, dy, n) => { for (const ss of paginas) { const v = localizador(ss).abaixo(re, dy, n); if (v) return v; } return ''; };
      p('cliente', q1.abaixo(/^NOME\/RAZ[ÃA]O SOCIAL$/i, 18, 0));
      p('transportista', q1.abaixo(/^NOME\/RAZ[ÃA]O SOCIAL$/i, 18, 1));
      p('placa1', pegar(/^PLACA DO VE[ÍI]CULO$/i, 18));
      /* QUANTIDADE, PESO BRUTO e NÚMERO ficam no quadro de volumes; se a nota não tiver, ficam em branco */
      let volumes = '', peso = '', numero = '';
      for (const ss of paginas) {
        const L = localizador(ss).achar(/^QUANTIDADE$/i); if (!L) continue;
        const quadro = localizador(ss.filter(s => s.y < L.y + 4 && L.y - s.y < 30));
        volumes = quadro.abaixo(/^QUANTIDADE$/i, 18, 0, /^[\d.,]+$/); peso = quadro.abaixo(/^PESO BRUTO$/i, 18, 0, /^[\d.,]+$/); numero = quadro.abaixo(/^N[ÚU]MERO$/i, 18);
        break;
      }
      const total = pegar(/^VALOR TOTAL DA NOTA$/i, 18);
      const prods = [];
      for (const ss of paginas) {
        const lc = localizador(ss), H = lc.achar(/^C[ÓO]DIGO DO PRODUTO$/i); if (!H) continue;
        const fim = ss.filter(s => s.y < H.y && /^(C[ÁA]LCULO DO ISSQN|DADOS ADICIONAIS|RESERVADO AO FISCO)/i.test(s.t.trim())).sort((a, b) => b.y - a.y)[0]?.y ?? -Infinity;
        for (const s of ss.filter(s => s.y < H.y - 3 && s.y > fim && Math.abs(s.x0 - H.x0) < 10).sort((a, b) => b.y - a.y)) {
          const m = lc.linha(s, 7).match(UNIDADE);
          if (m) prods.push({ item: s.t.trim().split(/\s/)[0], qtd: m[1] });
        }
      }
      if (!prods.length) for (const ss of paginas) { /* alternativa: código no padrão da Wheaton */
        const lc = localizador(ss);
        for (const s of ss.filter(s => /^[A-Z]\d{4}\.\d{4}\.[A-Z]\d{3}/.test(s.t))) prods.push({ item: s.t.split(/\s/)[0], qtd: lc.linha(s, 7).match(UNIDADE)?.[1] || '' });
      }
      /* quantidade de volumes, número, peso e valor total são da nota: vão na primeira linha dela */
      (prods.length ? prods : [{ item: '', qtd: '' }]).forEach((d, i) => res.itens.push({
        nf, item: d.item, embalaje: fmtSe(d.qtd), cantidad: i ? '' : fmtSe(volumes), volume: i ? '' : numero, peso: i ? '' : fmtSe(peso),
        valor: i ? '' : fmtSe(total, 2), fonte, pri: PRI.LAYOUT }));
    }
    return true;
  }

  if (/Factura Comercial/i.test(texto) && /Importador/i.test(texto)) {
    p('invoice', texto.match(/Factura Comercial:?\s*(\d{2}[\/.]\d{3,4})/i)?.[1], PRI.LAYOUT + 5);
    p('proforma', texto.match(/F-\d{2,5}\/20\d{2}/)?.[0], PRI.LAYOUT + 5);
    p('cliente', q.abaixo(/^Importador:?$/i, 18), PRI.LAYOUT + 2);
    p('pembarque', q.abaixo(/^Lugar de Embarque:?$/i, 20));
    p('pdesembarque', q.abaixo(/^Lugar de Destino:?$/i, 20));
    const un = [...texto.matchAll(/([\d.]+)\s*\(UN\)/gi)].reduce((a, m) => a + numBR(m[1]), 0);
    res.extras = { fonte, cantidad: fmtSe(q.abaixo(/^Embalaje:$/i, 20)), embalaje: un ? fmtNum(un) : '',
      peso: fmtSe(q.abaixo(/^P\.? ?Bruto/i, 20)), volume: fmtSe(q.abaixo(/^Volumen/i, 20)) };
    return true;
  }

  if (/ORDEM DE COLETA/i.test(texto)) {
    p('orden', texto.match(/N\s*[°º]\s*:\s*(\d+)/)?.[1]);
    p('transportista', [...segs].sort((a, b) => b.y - a.y).find(s => /LTDA|S\.?A\.?$|EIRELI/i.test(s.t))?.t, PRI.LAYOUT - 2);
    p('contenedor', q.abaixo(/^N[°º] DO CONTAINER$/i));
    p('tipo', [q.abaixo(/^TAM\.$/i), q.abaixo(/^TIPO$/i)].filter(Boolean).join(' '));
    p('tara', q.abaixo(/^TARA$/i));
    p('lacre', q.abaixo(/^LACRE$/i));
    p('agente', q.direita(/^AGENCIA ?\/ ?ARMADOR$/i));
    const reserva = q.direita(/^RESERVA ?\/ ?DI$/i); if (!/DU-?E/i.test(reserva)) p('reserva', reserva);
    p('retirada', q.abaixo(/^TERMINAL DE RETIRADA$/i, 22));
    const entrega = q.achar(/^TERMINAL DE ENTREGA$/i);
    if (entrega) p('full', localizador(segs.filter(s => s.y < entrega.y && entrega.y - s.y < 22)).direita(/^LOCAL$/i));
    p('conductor', q.direita(/^MOTORISTA$/i));
    p('placa1', q.direita(/^CAVALO$/i), PRI.LAYOUT + 3);
    p('placa2', q.direita(/^CARRETA$/i), PRI.LAYOUT + 3);
    due();
    return true;
  }
  return false;
}

/* a factura completa o que a nota fiscal não traz (ex.: volume em m³) */
function completarItens(itens, x) {
  if (!x) return itens;
  if (!itens.length) return [{ nf: '', item: '', cantidad: x.cantidad, embalaje: x.embalaje, volume: '', peso: x.peso, valor: '' }];
  const chaves = itens.length === 1 ? ['cantidad', 'embalaje', 'peso'] : [];
  for (const k of chaves) if (!itens[0][k]) itens[0][k] = x[k];
  return itens;
}
