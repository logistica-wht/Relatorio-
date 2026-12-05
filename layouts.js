/* Leitura específica dos documentos do embarque: DANFE, Factura Comercial e Ordem de Coleta.
   Usa a posição do texto na página, porque nesses PDFs o valor fica abaixo ou ao lado do rótulo. */
'use strict';
function localizador(segs) {
  const achar = (re, n = 0) => segs.filter(s => re.test(s.t.trim())).sort((a, b) => b.y - a.y || a.x0 - b.x0)[n];
  const naLinha = L => segs.filter(s => s !== L && Math.abs(s.y - L.y) < 4 && s.x0 > L.x0).sort((a, b) => a.x0 - b.x0);
  return {
    achar,
    abaixo(re, dy = 20, n = 0) { // valor dentro da coluna que começa no rótulo
      const L = achar(re, n); if (!L) return '';
      const limite = naLinha(L)[0]?.x0 ?? Infinity;
      const c = segs.filter(s => s.y < L.y - 3 && L.y - s.y < dy && (s.x0 + s.x1) / 2 > L.x0 - 8 && (s.x0 + s.x1) / 2 < limite - 2).sort((a, b) => b.y - a.y || a.x0 - b.x0);
      return c[0]?.t.trim() || '';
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
    const chave = (texto.match(/(?:\d{4}[ \t]*){11}/)?.[0] || '').replace(/\s/g, '');
    const nf = chave ? String(+chave.slice(25, 34)) : '';
    p('cliente', q.abaixo(/^NOME\/RAZ[ÃA]O SOCIAL$/i, 18, 0));
    p('transportista', q.abaixo(/^NOME\/RAZ[ÃA]O SOCIAL$/i, 18, 1));
    p('placa1', q.abaixo(/^PLACA DO VE[ÍI]CULO$/i, 18));
    const volumes = q.abaixo(/^QUANTIDADE$/i, 18), peso = q.abaixo(/^PESO BRUTO$/i, 18), total = q.abaixo(/^VALOR TOTAL DA NOTA$/i, 18);
    const prods = segs.filter(s => /^[A-Z]\d{4}\.\d{4}\.[A-Z]\d{3}/.test(s.t)).map(s => {
      const m = q.linha(s, 7).match(/\s(?:un|und|pc|pç|mil|mi|cx|kg)\s+([\d.]+,\d{2,4})\s+[\d.]+,\d+\s+([\d.]+,\d{2})/i);
      return { item: s.t.split(/\s/)[0], qtd: m?.[1] || '', valor: m?.[2] || '' };
    });
    (prods.length ? prods : [{ item: '', qtd: '', valor: '' }]).forEach((d, i) => res.itens.push({
      nf, item: d.item, embalaje: fmtSe(d.qtd), cantidad: i ? '' : fmtSe(volumes), peso: i ? '' : fmtSe(peso),
      valor: fmtSe(prods.length > 1 ? d.valor : total, 2), volume: '', fonte, pri: PRI.LAYOUT }));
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
  if (!itens.length) return [{ nf: '', item: '', cantidad: x.cantidad, embalaje: x.embalaje, volume: x.volume, peso: x.peso, valor: '' }];
  const chaves = itens.length === 1 ? ['cantidad', 'embalaje', 'volume', 'peso'] : ['volume'];
  for (const k of chaves) if (!itens[0][k]) itens[0][k] = x[k];
  return itens;
}
