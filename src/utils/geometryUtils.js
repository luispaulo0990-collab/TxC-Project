/* ─── Geometria e Auxiliares de Cálculo ────────────────────── */

export function segIntersect(p1, p2, p3, p4) {
  const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
  const u = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
  if (t <= 0.001 || t >= 0.999 || u <= 0.001 || u >= 0.999) return null;
  return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
}

export const contraste = (hex) => {
  if (!hex || typeof hex !== "string") return "#000000";
  const h = hex.replace("#", "");
  if (h.length < 6) return "#000000";
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? "#000000" : "#FFFFFF";
};

export const normalizar = (s) => {
  return String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
};

/* ─── Posição do texto (rótulo) ao longo de uma linha ──────────
 * `rotuloPos` é uma fração do comprimento da linha: 0 = início, 1 = fim.
 * Sem valor salvo, o texto fica no meio (0.5), como sempre foi. */
export const ROTULO_POS_MIN = 0.05;
export const ROTULO_POS_MAX = 0.95;

export function posicaoRotulo(a) {
  const v = Number(a?.rotuloPos);
  if (a?.rotuloPos == null || !Number.isFinite(v)) return 0.5;
  return Math.min(ROTULO_POS_MAX, Math.max(ROTULO_POS_MIN, v));
}

/**
 * Projeta o deslocamento do mouse (dx, dy) sobre a direção da linha (lx, ly)
 * e devolve a nova fração, limitada para o texto não sair das pontas.
 */
export function moverRotuloAoLongoDaLinha(r0, dx, dy, lx, ly) {
  const comp2 = lx * lx + ly * ly;
  if (!(comp2 > 0)) return r0;
  const r = r0 + (dx * lx + dy * ly) / comp2;
  const limitado = Math.min(ROTULO_POS_MAX, Math.max(ROTULO_POS_MIN, r));
  return Math.round(limitado * 1000) / 1000;
}
