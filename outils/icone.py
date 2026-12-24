"""Dessine l'icône : l'iPhone Duo plié comme un ordinateur portable.
Usage : python3 outils/icone.py > icone.svg, puis rendre en 180, 192 et 512 pixels."""
from math import cos, sin, radians, pi

L, P = 6.69, 4.75           # largeur et profondeur d'une moitié, aux proportions du Duo
PENCHE = radians(17)        # inclinaison de l'écran vers l'arrière
PLONGEE, DIST, FOCALE = radians(33), 17, 765
CX, CY = 256, 272

def projeter(x, y, z):      # x : droite, y : haut, z : vers toi ; origine sur la charnière
    y2 = y * cos(PLONGEE) - z * sin(PLONGEE)
    z2 = y * sin(PLONGEE) + z * cos(PLONGEE)
    k = FOCALE / (DIST - z2)
    return CX + x * k, CY - y2 * k

base = lambda x, d, h=0: projeter(x, h, d)                          # d : distance à la charnière
ecran = lambda x, d, h=0: projeter(x, d * cos(PENCHE), -d * sin(PENCHE))

def arrondi(plan, x0, d0, x1, d1, r, h=0):
    """Rectangle aux quatre coins arrondis (rayons r, dans l'ordre des coins), projeté."""
    r = r if isinstance(r, tuple) else (r,) * 4
    pts = []
    for (cx, cy, a), q in zip(((x0 + r[0], d0 + r[0], 180), (x1 - r[1], d0 + r[1], 270), (x1 - r[2], d1 - r[2], 0), (x0 + r[3], d1 - r[3], 90)), r):
        for i in range(9):
            t = radians(a) + i / 8 * pi / 2
            pts.append(plan(cx + q * cos(t), cy + q * sin(t), h))
    return 'M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in pts) + 'Z'

def forme(d, fond): print(f'<path d="{d}" fill="{fond}"/>')

m = L / 2
print('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">')
print('<defs><linearGradient id="f" x2="0" y2="1"><stop stop-color="#F9C861"/><stop offset="1" stop-color="#EE9F2D"/></linearGradient></defs>')
print('<rect width="512" height="512" fill="#17343D"/>')

# Écran relevé : cadre clair, dalle noire, bureau safran
forme(arrondi(ecran, -m, 0, m, P, (.12, .12, .62, .62)), '#DBE6E6')
forme(arrondi(ecran, -m + .17, .1, m - .17, P - .17, (.06, .06, .48, .48)), '#0C2229')
forme(arrondi(ecran, -m + .36, .3, m - .36, P - .36, (.1, .1, .32, .32)), 'url(#f)')
forme(arrondi(ecran, -.62, P - .82, .62, P - .52, .15), '#0C2229')   # caméra
# Curseur de la souris
x, y = ecran(-.7, 3.05); e = 3.8
print(f'<path transform="translate({x:.1f} {y:.1f}) scale({e})" d="M0 0V21L5 16.4L8.4 24L12.2 22.3L8.9 14.9H15.6Z" fill="#0C2229"/>')

# Tranche avant, puis base : clavier et trackpad
forme(arrondi(base, -m, 0, m, P, (.12, .12, .62, .62), -.3), '#9FB5B8')
forme(arrondi(base, -m, 0, m, P, (.12, .12, .62, .62)), '#DBE6E6')
forme(arrondi(base, -m + .17, .1, m - .17, P - .17, (.06, .06, .48, .48)), '#0C2229')
n, g, x0 = 6, .16, m - .42
t = (2 * x0 - (n - 1) * g) / n
for rang in range(2):
    d = .36 + rang * 1.02
    for i in range(n):
        gauche = -x0 + i * (t + g)
        forme(arrondi(base, gauche, d, gauche + t, d + .86, .14), '#F4B63F' if (rang, i) == (1, 0) else '#DBE6E6')
forme(arrondi(base, -1.75, 2.55, 1.75, P - .46, .26), '#41636D')
# Charnière
a, b = base(-m + .5, 0, .04), base(m - .5, 0, .04)
print(f'<path d="M{a[0]:.1f} {a[1]:.1f}H{b[0]:.1f}" stroke="#9FB5B8" stroke-width="9" stroke-linecap="round"/>')
print('</svg>')
