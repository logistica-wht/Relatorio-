/* Geração do PDF. A página de dados é desenhada a partir do mesmo slide do PowerPoint,
   por isso os dois arquivos saem com o mesmo conteúdo e as mesmas medidas. */
'use strict';
async function gerarPdf(dados, itens, fotos, ampliar) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const zip = await JSZip.loadAsync(await (await gerarPptx(dados, itens, fotos, ampliar)).arrayBuffer());
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica), negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(await zip.file('ppt/media/logo.png').async('uint8array'));
  const PT = 1 / 12700, CM = 72 / 2.54, LARG = 10080625 * PT, ALT = 7559675 * PT;
  const cor = h => rgb(...[0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  const aceitos = new Set(normal.getCharacterSet());
  const limpo = s => [...String(s).normalize('NFC')].map(c => aceitos.has(c.codePointAt(0)) ? c : /\s/.test(c) ? ' ' : '?').join('');
  const filho = (e, n) => e && [...e.children].find(c => c.localName === n);

  function escrever(pg, texto, x, topo, largura, tam, fonte, tinta, centro) {
    texto = limpo(texto); if (!texto.trim()) return;
    const w = fonte.widthOfTextAtSize(texto, tam);
    if (w > largura) tam *= largura / w; /* texto longo diminui para caber na célula */
    const x0 = centro ? x + (largura - fonte.widthOfTextAtSize(texto, tam)) / 2 : x;
    pg.drawText(texto, { x: x0, y: ALT - topo - tam * 0.93, size: tam, font: fonte, color: tinta });
  }

  const quantas = blocos(itens, LINHAS_ITENS).length;
  for (let n = 1; n <= quantas; n++) {
    const doc = xmlDe(await zip.file(`ppt/slides/slide${n}.xml`).async('string'));
    const pg = pdf.addPage([LARG, ALT]);
    const azul = cor('003f80');
    escrever(pg, 'Informe de Contenedor Nº ' + (dados.num || ''), 1 * CM, 0.9 * CM, 12.8 * CM, 20, negrito, azul);
    escrever(pg, 'Fecha: ' + (dados.fecha || ''), 14.8 * CM, 0.9 * CM, 7 * CM, 20, negrito, azul);
    pg.drawImage(logo, { x: 22.1 * CM, y: ALT - (0.746 + 0.979) * CM, width: 4.903 * CM, height: 0.979 * CM });
    for (const quadro of doc.getElementsByTagNameNS(P, 'graphicFrame')) {
      const off = quadro.getElementsByTagNameNS(A, 'off')[0];
      const colunas = [...quadro.getElementsByTagNameNS(A, 'gridCol')].map(c => c.getAttribute('w') * PT);
      let topo = off.getAttribute('y') * PT;
      for (const tr of quadro.getElementsByTagNameNS(A, 'tr')) {
        const alt = tr.getAttribute('h') * PT;
        let x = off.getAttribute('x') * PT, col = 0;
        for (const tc of [...tr.children].filter(c => c.localName === 'tc')) {
          const i = col++;
          if (tc.getAttribute('hMerge')) continue;
          const larg = colunas.slice(i, i + (+tc.getAttribute('gridSpan') || 1)).reduce((a, b) => a + b, 0);
          const fundo = filho(filho(filho(tc, 'tcPr'), 'solidFill'), 'srgbClr')?.getAttribute('val');
          pg.drawRectangle({ x, y: ALT - topo - alt, width: larg, height: alt, color: fundo ? cor(fundo) : undefined, borderColor: rgb(1, 1, 1), borderWidth: 0.7 });
          const par = tc.getElementsByTagNameNS(A, 'p')[0], runs = [...par.getElementsByTagNameNS(A, 'r')];
          if (runs.length) {
            const rpr = filho(runs[0], 'rPr');
            const texto = runs.map(r => filho(r, 't').textContent).join('');
            const tam = (+rpr?.getAttribute('sz') || 1000) / 100;
            escrever(pg, texto, x + 6, topo + (alt - tam) / 2, larg - 12, tam, rpr?.getAttribute('b') === '1' ? negrito : normal, rgb(0, 0, 0), filho(par, 'pPr')?.getAttribute('algn') === 'ctr');
          }
          x += larg;
        }
        topo += alt;
      }
    }
  }
  for (const pagina of paginasDeFotos(fotos, ampliar)) {
    const pg = pdf.addPage([LARG, ALT]);
    for (const c of pagina) pg.drawImage(await pdf.embedJpg(c.foto.bytes), { x: c.x * CM, y: ALT - (c.y + c.h) * CM, width: c.w * CM, height: c.h * CM });
  }
  pdf.setTitle(nomeArquivo(dados, 'pdf').replace(/\.pdf$/, ''));
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
