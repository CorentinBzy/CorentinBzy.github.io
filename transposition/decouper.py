#!/usr/bin/env python3
"""Prépare la photo d'une partition pour la lecture : page redressée, portées mises à l'horizontale,
une image agrandie par demi-système, avec la ligne du milieu de chaque portée en rouge et les autres en bleu.

  pip install opencv-python-headless numpy scipy      (dans un environnement Python)
  python3 decouper.py photo.jpg /tmp/page1            écrit /tmp/page1/s1-a.png, s1-b.png… et portees.json
  python3 decouper.py photo.jpg /tmp/page1 3,3,3      si les portées sont mal regroupées : le nombre par système
"""
import json, os, sys
import cv2
import numpy as np
from scipy.signal import find_peaks

CIBLE = 18          # écart voulu entre deux lignes de portée, en pixels, dans les images produites


def redresser(img):
    """Cherche la feuille claire sur un fond plus sombre ; sans fond visible, garde l'image entière."""
    g = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (0, 0), 9)
    _, m = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((61, 61), np.uint8))
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    h, w = g.shape
    if not cs: return img
    c = max(cs, key=cv2.contourArea)
    if not .35 * h * w < cv2.contourArea(c) < .97 * h * w: return img
    q = cv2.approxPolyDP(cv2.convexHull(c), .03 * cv2.arcLength(c, True), True).reshape(-1, 2).astype(np.float32)
    # une ombre qui mord sur la feuille donne un contour creux ou de travers : mieux vaut alors garder toute la photo
    if len(q) != 4 or cv2.contourArea(c) < .96 * cv2.contourArea(q): return img
    cotes = [np.linalg.norm(q[i] - q[(i + 1) % 4]) for i in range(4)]
    if max(cotes[0] / cotes[2], cotes[2] / cotes[0], cotes[1] / cotes[3], cotes[3] / cotes[1]) > 1.14: return img
    s, d = q.sum(1), q[:, 0] - q[:, 1]
    q = np.float32([q[s.argmin()], q[d.argmax()], q[s.argmax()], q[d.argmin()]])
    L = int(max(np.linalg.norm(q[0] - q[1]), np.linalg.norm(q[3] - q[2]))); H = int(max(np.linalg.norm(q[0] - q[3]), np.linalg.norm(q[1] - q[2])))
    return cv2.warpPerspective(img, cv2.getPerspectiveTransform(q, np.float32([[0, 0], [L, 0], [L, H], [0, H]])), (L, H), flags=cv2.INTER_CUBIC)


def encre(gris):
    """Image de l'encre (0 à 1), sans les ombres de la photo."""
    fond = cv2.GaussianBlur(cv2.morphologyEx(gris, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8)), (0, 0), 15)
    return np.clip(1 - gris.astype(np.float32) / np.maximum(fond, 1), 0, 1)


PENTES = np.arange(-.08, .081, .01)


def trouver_portees(e):
    """Cinq lignes régulières, suivies de bande en bande, même penchées. Renvoie l'écart et, par portée, les points (x, y) de la ligne du milieu."""
    h, w = e.shape
    pas = w // 24; L = pas * 3 // 2
    centres = list(range(pas, w - pas + 1, pas))
    fin = np.arange(h * 2) / 2

    def profil(cx, pente):                         # moyenne le long d'une droite de cette pente
        x = np.arange(max(0, cx - L // 2), min(w, cx + L // 2)); d = np.round((x - cx) * pente).astype(int)
        y = np.clip(np.arange(h)[:, None] + d[None], 0, h - 1)
        return e[y, x[None]].mean(1)
    P = {(k, p): profil(cx, p) for k, cx in enumerate(centres) for p in PENTES}

    def peigne(p, s, filtre):
        q = np.interp(fin, np.arange(h), p - cv2.blur(p.reshape(-1, 1), (1, int(filtre) * 2 + 1)).ravel())
        d = s * 2; lignes = [np.roll(q, -int(round(j * d))) for j in (-2, -1, 0, 1, 2)]
        entre = (np.roll(q, int(round(d / 2))) + np.roll(q, -int(round(d / 2)))) / 2
        # une sixième ligne juste au-dessus ou au-dessous : on est décalé d'une ligne
        hors = np.maximum(np.roll(q, int(round(3 * d))), np.roll(q, -int(round(3 * d))))
        return np.minimum.reduce(lignes) * 2 + sum(lignes) / 5 - np.maximum(entre, 0) - .8 * np.clip(hors, 0, .2)

    # écart entre les lignes : celui pour lequel on trouve le plus de groupes de cinq
    def nette(k): return max(PENTES, key=lambda p: np.abs(np.diff(P[k, p])).sum())
    choisis = [P[k, nette(k)] for k in range(3, len(centres) - 3, 2)]
    def note(s):
        t = 0
        for p in choisis:
            n = peigne(p, s, s); pc, _ = find_peaks(n, height=.08, distance=int(s * 10)); t += n[pc].sum()
        return t
    ecart = max(np.arange(6, 46, .5), key=note)

    # force du motif « cinq lignes » à chaque hauteur de chaque bande
    force = np.full((len(centres), len(fin)), -9.0); pente_de = np.zeros_like(force); ecart_de = np.full_like(force, ecart)
    for (k, pente), p in P.items():
        for s in np.arange(ecart * .94, ecart * 1.065, max(.25, ecart * .03)):
            n = peigne(p, s, ecart); m = n > force[k]; force[k][m] = n[m]; pente_de[k][m] = pente; ecart_de[k][m] = s
    # départ : les points les plus nets ; puis on suit la portée à gauche et à droite, sans sauter d'une ligne
    germes = sorted(((force[k][y], k, y) for k in range(len(centres)) for y in find_peaks(force[k], height=.12, distance=int(ecart * 4))[0]), reverse=True)
    pris, portees = np.zeros_like(force, bool), []
    for _, k0, y0 in germes:
        if pris[k0][y0]: continue
        c = {k0: (fin[y0], pente_de[k0][y0])}
        for sens in (1, -1):
            k, (y, p) = k0, c[k0]; vides = 0
            while 0 <= k + sens < len(centres) and vides < 4:
                k += sens; vu = y + sens * p * pas
                a, b = (int(np.clip((vu + t * ecart) * 2, 0, len(fin) - 1)) for t in (-.42, .42))
                if b <= a: break
                m = a + int(force[k][a:b + 1].argmax())
                if force[k][m] > .05:
                    p += .5 * (np.clip((fin[m] - y) * sens / pas, p - .03, p + .03) - p); y = fin[m]; c[k] = (y, p); vides = 0
                else: y = vu; vides += 1
        ks = sorted(c); f = [force[k][int(c[k][0] * 2)] for k in ks]
        if len(ks) < len(centres) * .4 or np.median(f) < .1: continue
        if np.mean([pris[k][int(c[k][0] * 2)] for k in ks]) > .3: continue
        for k in ks: y = c[k][0]; pris[k][max(0, int((y - ecart * 4.5) * 2)):int((y + ecart * 4.5) * 2)] = True
        portees.append(([centres[k] for k in ks], [c[k][0] for k in ks], float(np.median([ecart_de[k][int(c[k][0] * 2)] for k in ks]))))
    portees.sort(key=lambda c: np.mean(c[1]))

    # une portée qui glisse d'une ligne en route se voit à côté de ses voisines : on la recale sur leur forme
    def saute(p):
        y = np.array(p[1]); k = [centres.index(x) for x in p[0]]; return min(reste(y, k, v) for v in voisins) > .55 * ecart if voisins else False

    def reste(y, k, v):
        f = dict(zip([centres.index(x) for x in v[0]], v[1])); c = [n for n, a in enumerate(k) if a in f]
        if len(c) < 6: return 9e9
        r = y[c] - np.array([f[k[n]] for n in c]); X = np.array([k[n] for n in c]); return np.ptp(r - np.polyval(np.polyfit(X, r, 1), X))
    for i, p in enumerate(portees):
        voisins = [portees[j] for j in (i - 2, i - 1, i + 1, i + 2) if 0 <= j < len(portees)]
        if not saute(p): continue
        # voisine la plus proche qui s'accorde elle-même avec une autre
        sures = [v for v in voisins if any(reste(np.array(v[1]), [centres.index(x) for x in v[0]], u) < .4 * ecart for u in portees if u is not v and u is not p)]
        if not sures: continue
        v = min(sures, key=lambda v: abs(np.mean(v[1]) - np.mean(p[1]))); f = dict(zip(v[0], v[1])); communs = [x for x in p[0] if x in f]
        if len(communs) < 6: continue
        base = np.median([dict(zip(p[0], p[1]))[x] - f[x] for x in communs]); essais = []
        for dec in (-1, 0, 1):
            pts, total = [], 0
            for x in v[0]:
                k = centres.index(x); a, b = (int(np.clip((f[x] + base + (dec + t) * ecart) * 2, 0, len(fin) - 1)) for t in (-.4, .4))
                if b > a: m = a + int(force[k][a:b + 1].argmax()); pts.append((x, fin[m])); total += max(0, force[k][m])
            essais.append((total, pts))
        pts = max(essais)[1]; portees[i] = ([x for x, _ in pts], [y for _, y in pts], p[2])
    return float(ecart), portees, pas


def suivre(x, y, w):
    """Courbe de la ligne du milieu : points aberrants retirés, léger lissage, prolongée tout droit aux bords."""
    if len(x) > 6:
        a = np.polyfit(x, y, 3); r = np.abs(np.polyval(a, x) - y); bons = r < max(2.5, 3 * np.median(r)); x, y = x[bons], y[bons]
    lisse = np.array([np.polyval(np.polyfit(x[v], y[v], 1), c) for c in x for v in [np.argsort(np.abs(x - c))[:5]]]) if len(x) > 5 else y
    X = np.arange(w); out = np.interp(X, x, lisse)
    for bord, v in ((X < x[0], slice(0, 4)), (X > x[-1], slice(-4, None))):
        p = np.polyfit(x[v], lisse[v], 1)[0]; k = 0 if bord[0] else -1; out[bord] = lisse[k] + p * (X[bord] - x[k])
    return out


def bonne_ligne(e, y, ecart):
    """0 si la courbe suit bien la ligne du milieu, -1 ou 1 si la portée est en fait une ligne plus haut ou plus bas."""
    h, w = e.shape; X = np.arange(w); l = cv2.GaussianBlur(e, (0, 0), ecart / 9)
    def rang(t): return l[np.clip(np.round(y + t * ecart).astype(int), 0, h - 1), X]
    net = {}
    for j in range(-4, 5):
        # une ligne est plus noire que ses deux côtés ; au-dehors de la portée, le côté intérieur peut être caché par une barre de croches
        d = rang(j) - (rang(j + np.sign(j) * .5) if abs(j) > 2 else (rang(j - .5) + rang(j + .5)) / 2)
        net[j] = max(0, float(np.percentile(d[int(w * .12):int(w * .88)], 30 if abs(j) > 2 else 50)))
    plein = np.median([net[j] for j in (-1, 0, 1)]) + 1e-6
    def note(d): return sum(min(net[j + d] / plein, 1) for j in range(-2, 3)) - min(net[d - 3] / plein, 1) - min(net[d + 3] / plein, 1)
    # les lignes supplémentaires et les croches imitent parfois une cinquième ligne : un côté presque aussi bon suffit
    m = max((-1, 1), key=note); gain = note(m) - note(0)
    return (m if gain > -.9 else 0), gain > -1.4


def main(photo, sortie, groupes=''):
    os.makedirs(sortie, exist_ok=True)
    img = redresser(cv2.imread(photo))             # imread applique l'orientation de la photo
    for _ in range(2):
        gris = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY); e = encre(gris)
        ecart, portees, pas = trouver_portees(e)
        if ecart >= CIBLE * .8: break
        img = cv2.resize(img, None, fx=CIBLE / ecart, fy=CIBLE / ecart, interpolation=cv2.INTER_CUBIC)
    if not portees: sys.exit('Aucune portée trouvée : découper la photo à la main.')
    h, w = e.shape
    ys, ecarts = [], [p[2] for p in portees]        # l'écart change un peu d'une portée à l'autre (perspective, petites portées)
    for (px, py, propre) in portees:
        y = suivre(np.array(px, float), np.array(py), w); d, doute = bonne_ligne(e, y, propre); ys.append(y + d * propre)
        if doute: print(f'Portée {len(ys)} de la page : vérifier que les lignes bleues tombent bien sur les lignes imprimées.')
    gauche = int(min(min(p[0]) for p in portees) - pas * 1.5); droite = int(max(max(p[0]) for p in portees) + pas * 1.5)
    gauche, droite = max(0, gauche), min(w, droite)
    # un système : portées reliées à gauche par un trait continu
    lisse = cv2.GaussianBlur(e, (0, 0), ecart / 10)
    def debut(i):                                  # là où les cinq lignes commencent
        def bande(j): return lisse[np.clip(np.round(ys[i] + j * ecart).astype(int), 0, h - 1), np.arange(w)]
        t = np.minimum.reduce([bande(j) for j in (-2, -1, 0, 1, 2)]) - (bande(-2.5) + bande(2.5)) / 2   # net seulement si les cinq y sont
        t = cv2.blur(t.reshape(1, -1).astype(np.float32), (int(ecart * 2) | 1, 1)).ravel(); x0, x1 = portees[i][0][0], portees[i][0][-1]
        x = np.flatnonzero(t[:x0 + pas * 3] > .4 * np.median(t[x0:x1])); return int(x[0] + ecart) if len(x) else x0
    debuts = [debut(i) for i in range(len(portees))]

    def relie(a, b):
        for x0 in range(max(0, int(min(debuts[a], debuts[b]) - ecart * 1.6)), min(w - 1, int(max(debuts[a], debuts[b]) + ecart))):
            y = np.arange(int(ys[a][x0] + ecart * 2.3), int(ys[b][x0] - ecart * 2.3))
            if len(y) < 3: continue
            for t in np.arange(-.08, .081, .02):   # le trait peut pencher avec la photo
                x = np.clip(np.round(x0 + t * (y - y[0])).astype(int), 1, w - 2)
                v = np.maximum(np.maximum(e[y, x - 1], e[y, x]), e[y, x + 1])
                if np.mean(v > .16) > .96 and np.median(v) > .25: return True
        return False
    systemes = [[0]]
    if groupes:
        t = [int(n) for n in groupes.split(',')]
        if sum(t) != len(portees): sys.exit(f'{len(portees)} portées trouvées, {sum(t)} demandées.')
        systemes = [list(range(sum(t[:n]), sum(t[:n + 1]))) for n in range(len(t))]
    else:
        for i in range(1, len(portees)): systemes[-1].append(i) if relie(i - 1, i) else systemes.append([i])
    infos = []
    for n, s in enumerate(systemes, 1):
        # mettre les portées à l'horizontale, à écart constant
        cible = [0.0]
        for a, b in zip(s, s[1:]): cible.append(cible[-1] + float(np.median(ys[b] - ys[a])))
        haut = ecart * 2 + (min(ecart * 9, np.median(ys[s[0]] - ys[s[0] - 1]) - ecart * 4) if s[0] else ecart * 9)
        bas = ecart * 2 + (min(ecart * 9, np.median(ys[s[-1] + 1] - ys[s[-1]]) - ecart * 4) if s[-1] + 1 < len(ys) else ecart * 9)
        Y = np.arange(-haut, cible[-1] + bas, dtype=np.float32)
        carte = np.zeros((len(Y), w), np.float32)
        # autour de chaque portée, rien n'est étiré (les lignes supplémentaires restent à leur place) ; l'écart se rattrape au milieu
        marges = [min(ecart * 7, (d - c) * .44) for c, d in zip(cible, cible[1:])]
        for x in range(w):
            v = [ys[i][x] for i in s]; ka, va = [cible[0] - 1000], [v[0] - 1000]
            for n_, m in enumerate(marges): ka += [cible[n_] + m, cible[n_ + 1] - m]; va += [v[n_] + m, v[n_ + 1] - m]
            carte[:, x] = np.interp(Y, ka + [cible[-1] + 1000], va + [v[-1] + 1000])
        plat = 255 - np.clip(cv2.remap(e, np.tile(np.arange(w, dtype=np.float32), (len(Y), 1)), carte, cv2.INTER_CUBIC) * 1.5, 0, 1) * 255
        vue = cv2.cvtColor(plat.astype(np.uint8), cv2.COLOR_GRAY2BGR)
        for c, i in zip(cible, s):                 # ligne du milieu en rouge, les quatre autres en bleu pâle
            for j in range(-2, 3):
                y = int(round(c + haut + j * ecarts[i])); coul = [40, 40, 255] if j == 0 else [255, 190, 120]
                vue[y - 1:y + 1, gauche:droite] = (vue[y - 1:y + 1, gauche:droite] * .45 + np.array(coul) * .55).astype(np.uint8)
        z = CIBLE / ecart; milieu = (gauche + droite) // 2; r = int(ecart * 5)
        for nom, a, b in (('a', gauche, milieu + r), ('b', milieu - r, droite)):
            cv2.imwrite(f'{sortie}/s{n}-{nom}.png', cv2.resize(vue[:, a:b], None, fx=z, fy=z, interpolation=cv2.INTER_CUBIC if z > 1 else cv2.INTER_AREA))
        infos.append({'portees': len(s)})
    json.dump({'ecart': ecart, 'systemes': infos}, open(f'{sortie}/portees.json', 'w'))
    print(len(systemes), 'systèmes, portées :', [len(s) for s in systemes], '- écart des lignes dans la photo :', round(ecart, 1), 'px')


if __name__ == '__main__': main(*sys.argv[1:4])
