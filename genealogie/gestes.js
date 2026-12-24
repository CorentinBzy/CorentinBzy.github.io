// Gestes communs à l'éventail, à l'arbre, à la carte et aux actes :
// un doigt (ou la souris) déplace, deux doigts ou la molette zooment, un simple toucher reste un clic.
export function gestes(el, { ignorer, debut, glisser, zoomer, fin }) {
  const doigts = new Map();
  let dernier;
  let bouge = false;
  let depart;
  let plusieurs = false;
  const milieu = () => {
    const a = [...doigts.values()];
    const r = el.getBoundingClientRect();
    const x = a.reduce((s, p) => s + p.x, 0) / a.length - r.left;
    const y = a.reduce((s, p) => s + p.y, 0) / a.length - r.top;
    return { x, y, ecart: a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0 };
  };
  el.addEventListener('pointerdown', (e) => {
    if (ignorer && e.target.closest(ignorer)) return;
    if (!doigts.size) {
      bouge = plusieurs = false;
      depart = e.clientX;
    } else plusieurs = true;
    debut?.();
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dernier = milieu();
  });
  addEventListener('pointermove', (e) => {
    if (!doigts.has(e.pointerId)) return;
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const m = milieu();
    if (!bouge && doigts.size < 2 && Math.hypot(m.x - dernier.x, m.y - dernier.y) < 7) return;
    if (!bouge) {
      bouge = true;
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
    }
    glisser(m.x - dernier.x, m.y - dernier.y);
    if (m.ecart && dernier.ecart) zoomer(m.ecart / dernier.ecart, m.x, m.y);
    dernier = m;
  });
  const leve = (e) => {
    if (!doigts.delete(e.pointerId)) return;
    if (doigts.size) dernier = milieu();
    else if (bouge) fin?.(plusieurs ? 0 : e.clientX - depart);
  };
  addEventListener('pointerup', leve);
  addEventListener('pointercancel', leve);
  // après un déplacement, le clic qui suit ne doit rien ouvrir
  el.addEventListener(
    'click',
    (e) => {
      if (!bouge) return;
      bouge = false;
      if (ignorer && e.target.closest(ignorer)) return;
      e.stopPropagation();
      e.preventDefault();
    },
    true,
  );
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      debut?.();
      const r = el.getBoundingClientRect();
      zoomer(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002)), e.clientX - r.left, e.clientY - r.top);
    },
    { passive: false },
  );
}

export const calme = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const borne = (x, min, max) => Math.min(max, Math.max(min, x));

// Appelle pas(0 → 1) en douceur ; la fonction rendue arrête l'animation
export function anime(duree, pas) {
  if (calme()) {
    pas(1);
    return () => {};
  }
  const t0 = performance.now();
  let id = requestAnimationFrame(function suite(t) {
    const u = borne((t - t0) / duree, 0, 1);
    pas(1 - (1 - u) ** 3);
    if (u < 1) id = requestAnimationFrame(suite);
  });
  return () => cancelAnimationFrame(id);
}
