"""Junta tudo em um único HTML que funciona sem internet e sem instalação."""
import base64, hashlib, pathlib
aqui = pathlib.Path(__file__).parent
ler = lambda n: (aqui / n).read_text(encoding='utf-8')
seguro = lambda s: s.replace('</script', '<\\/script').replace('<!--', '<\\!--')
modelos = ''.join(f"const {v}='{base64.b64encode((aqui/'../modelos'/a).read_bytes()).decode()}';\n" for v, a in [('MODELO_PPTX', 'modelo.pptx'), ('MODELO_ODP', 'modelo.odp')])
app = '\n'.join(ler(n) for n in ['leitor.js', 'layouts.js', 'gerar.js', 'pdf.js', 'app.js'])
partes = [
  f"<script>{seguro(ler('bibliotecas/jszip.min.js'))}</script>",
  f"<script>{seguro(ler('bibliotecas/pdf-lib.min.js'))}</script>",
  f'<script type="module">{seguro(ler("bibliotecas/pdf.worker.min.mjs"))}</script>',
  f'<script type="module">{seguro(ler("bibliotecas/pdf.min.mjs"))}</script>',
  f'<script>\n{modelos}</script>',
  f'<script type="module">\n{app}\n</script>',
]
partes.append(f"<script>{ler('instalar.js')}</script>")
icone = 'data:image/png;base64,' + base64.b64encode((aqui / '../icons/icon-192.png').read_bytes()).decode()
html = ler('pagina.html').replace('__ICONE__', icone).replace('<!--SCRIPTS-->', '\n'.join(partes))
(aqui / '../index.html').write_text(html, encoding='utf-8', newline='\n')
versao = hashlib.sha256(html.encode()).hexdigest()[:10]
(aqui / '../sw.js').write_text(ler('sw.modelo.js').replace('__VERSAO__', versao), encoding='utf-8')
