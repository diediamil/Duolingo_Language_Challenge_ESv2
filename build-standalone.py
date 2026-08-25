#!/usr/bin/env python3
"""Genera duolingo-language-challenge.html: la misma aplicación en un único
archivo, con el CSS, el JS y el favicon embebidos. No hace falta ejecutarlo
para desplegar en GitHub Pages; index.html funciona tal cual."""
import base64, pathlib

root = pathlib.Path(__file__).parent
html = (root / 'index.html').read_text(encoding='utf-8')
css  = (root / 'styles.css').read_text(encoding='utf-8')
js   = (root / 'script.js').read_text(encoding='utf-8')
ico  = (root / 'assets' / 'favicon.svg').read_bytes()

data_uri = 'data:image/svg+xml;base64,' + base64.b64encode(ico).decode('ascii')

out = (html
       .replace('<link rel="icon" href="./assets/favicon.svg" type="image/svg+xml">',
                f'<link rel="icon" href="{data_uri}" type="image/svg+xml">')
       .replace('<link rel="stylesheet" href="./styles.css">', '<style>\n' + css + '\n</style>')
       .replace('<script src="./script.js"></script>', '<script>\n' + js + '\n</script>'))

assert 'href="./styles.css"' not in out and 'src="./script.js"' not in out and './assets/' not in out
(root / 'duolingo-language-challenge.html').write_text(out, encoding='utf-8')
print('duolingo-language-challenge.html generado:', len(out), 'bytes')
