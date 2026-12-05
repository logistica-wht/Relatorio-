"""Gera os modelos limpos (somente a página 1) a partir do ODP original."""
import zipfile, re, subprocess, shutil, tempfile, os, sys
src = sys.argv[1]; out = os.path.abspath(sys.argv[2]); tmp = tempfile.mkdtemp()

def so_pagina1(c):
    pages = list(re.finditer(r'<draw:page [^>]*>.*?</draw:page>', c, re.S))
    for m in reversed(pages[1:]):
        c = c[:m.start()] + c[m.end():]
    # remove o objeto de fórmula vazio que fica fora da página
    c = re.sub(r'<draw:frame (?:(?!</draw:frame>).)*?<draw:object (?:(?!</draw:frame>).)*?</draw:frame>', '', c, flags=re.S)
    return c

odp = os.path.join(out, 'modelo.odp')
with zipfile.ZipFile(src) as zi, zipfile.ZipFile(odp, 'w', zipfile.ZIP_DEFLATED) as zo:
    for n in zi.namelist():
        if n.startswith(('Object', 'Thumbnails')): continue
        d = zi.read(n)
        if n == 'content.xml': d = so_pagina1(d.decode()).encode()
        if n == 'META-INF/manifest.xml':
            d = re.sub(r'<manifest:file-entry [^>]*full-path="(?:Object|ObjectReplacements|Thumbnails)[^>]*/>', '', d.decode()).encode()
        zo.writestr(n, d, zipfile.ZIP_STORED if n == 'mimetype' else zipfile.ZIP_DEFLATED)

subprocess.run(['soffice', '--headless', '--convert-to', 'pptx', '--outdir', tmp, odp], check=True, capture_output=True)
logo = zipfile.ZipFile(src).read('Pictures/100000010000015800000068425CF092E5A94C23.png')
with zipfile.ZipFile(os.path.join(tmp, 'modelo.pptx')) as zi, zipfile.ZipFile(os.path.join(out, 'modelo.pptx'), 'w', zipfile.ZIP_DEFLATED) as zo:
    for n in zi.namelist():
        d = zi.read(n)
        if n.endswith('image1.emf'): n, d = 'ppt/media/logo.png', logo
        elif n.endswith(('.rels', '[Content_Types].xml')):
            s = d.decode().replace('image1.emf', 'logo.png')
            s = re.sub(r'<Override PartName="/ppt/media/logo.png"[^>]*/>', '', s)
            if 'Extension="jpg"' not in s: s = s.replace('<Default Extension="xml"', '<Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="xml"')
            d = s.encode()
        zo.writestr(n, d)
