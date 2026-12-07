# Mide el contraste WCAG de los pares texto/fondo de los tokens de color, en ambos temas.
# Uso (desde la raíz del repo): python3 tools/contraste.py [ruta/a/styles.css]
# Debe terminar con FALLAS 0.
import os, re, sys
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
css = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'public', 'css', 'styles.css')
src = open(css, encoding='utf8').read()

def bloque(sel):
    m = re.search(re.escape(sel) + r'\s*\{(.*?)\}', src, re.S)
    return dict(re.findall(r'--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})', m.group(1)))

def rgb(h): h = h.lstrip('#'); return [int(h[i:i+2], 16) for i in (0, 2, 4)]
def lum(h):
    c = [v/255 for v in rgb(h)]
    c = [v/12.92 if v <= .03928 else ((v+.055)/1.055)**2.4 for v in c]
    return .2126*c[0] + .7152*c[1] + .0722*c[2]
def ratio(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True); return (la+.05)/(lb+.05)
def mix(fg, bg, a):
    f, b = rgb(fg), rgb(bg); return '#' + ''.join('%02X' % round(f[i]*a + b[i]*(1-a)) for i in range(3))

luz = bloque(':root'); osc = dict(luz); osc.update(bloque('html[data-theme="dark"]'))
AREAS = ['espiritual', 'familiar', 'fisica', 'financiera', 'profesional', 'personal']
fallas = 0
for nom, T in (('claro', luz), ('oscuro', osc)):
    g = lambda k: T.get(k)
    pares = [('muted', 'bg'), ('muted', 'card'), ('muted', 'card2'), ('text', 'card'),
             ('blue', 'card'), ('blue', 'bluebg'), ('calm', 'card'), ('calm', 'calmbg'),
             ('warn', 'card'), ('warn', 'warnbg'), ('risk', 'card'), ('risk', 'riskbg'),
             ('star-text', 'card'), ('on-accent', 'blue'), ('on-accent', 'calm'), ('bg', 'text'),
             ('fire-text', 'card'), ('fire-text', 'bg'), ('star-text', 'bg'),
             # escenario de "Meta lograda" (fondo más claro del degradado)
             ('stage-text', 'ember-1'), ('stage-muted', 'ember-1'), ('fire3', 'ember-1')]
    for a in AREAS:
        pares += [('a-' + a, 'card'), ('a-' + a, 'a-' + a + '-bg')]
    print('== tema', nom)
    for fg, bg in pares:
        if not g(fg) or not g(bg): print('   falta token', fg, bg); fallas += 1; continue
        r = ratio(g(fg), g(bg)); ok = r >= 4.5
        if not ok: fallas += 1
        print('  %s %-16s sobre %-16s %5.2f' % ('OK ' if ok else 'BAJO', fg, bg, r))
print('FALLAS', fallas)
