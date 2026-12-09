/* ─── Linhas personalizadas no eixo vertical (pavimentos/faixas) ──
 * Além de Fundação, Térreo, Tipo, Cobertura e Tampa, o planejador pode criar
 * faixas com nome livre (ex.: "Infra", "Elevadores") em qualquer posição da torre.
 *
 * Local salvo em proj.locais[]: { id, torreId, nome, tipo: "PERSONALIZADO", ordem }
 * `ordem` maior = mais alto no gráfico.
 */

export const TIPO_PERSONALIZADO = "PERSONALIZADO";

/** Locais de uma torre, de baixo (ordem menor) para cima. */
export function locaisDaTorre(locais, torreId) {
  return (locais || []).filter((l) => l.torreId === torreId).slice().sort((a, b) => a.ordem - b.ordem);
}

/**
 * Insere uma linha personalizada na torre, acima ou abaixo de um local de referência,
 * e renumera `ordem` da torre (0..n-1, de baixo para cima). Outras torres não mudam.
 * @param {"acima"|"abaixo"} posicao
 */
export function inserirLinhaPersonalizada(locais, { id, torreId, nome, refLocalId, posicao = "acima" }) {
  const daTorre = locaisDaTorre(locais, torreId);
  const nova = { id, torreId, nome: String(nome || "").trim() || "Linha personalizada", tipo: TIPO_PERSONALIZADO, ordem: 0 };
  let idx = daTorre.findIndex((l) => l.id === refLocalId);
  if (idx < 0) idx = posicao === "abaixo" ? 0 : daTorre.length - 1; // sem referência: base ou topo
  const insertAt = posicao === "abaixo" ? Math.max(0, idx) : idx + 1;
  const ordenados = [...daTorre.slice(0, insertAt), nova, ...daTorre.slice(insertAt)];
  const novaOrdem = new Map(ordenados.map((l, i) => [l.id, i]));
  const outros = (locais || []).filter((l) => l.torreId !== torreId);
  return [...outros, ...ordenados.map((l) => (l.ordem === novaOrdem.get(l.id) && l !== nova ? l : { ...l, ordem: novaOrdem.get(l.id) }))];
}

/** Atividades que usam o local (início, fim ou pavimento atual). */
export function atividadesQueUsamLocal(atividades, localId) {
  return (atividades || []).filter(
    (a) => a.locIniId === localId || a.locFimId === localId || a.pavimentoAtualId === localId
  );
}

/**
 * Remove uma linha personalizada. Recusa se alguma atividade começa/termina nela
 * (removê-la deixaria a atividade sem posição no gráfico).
 * @returns {{ ok: true, locais } | { ok: false, motivo: string }}
 */
export function removerLinhaPersonalizada(locais, atividades, localId) {
  const l = (locais || []).find((x) => x.id === localId);
  if (!l) return { ok: false, motivo: "Linha não encontrada." };
  if (l.tipo !== TIPO_PERSONALIZADO) return { ok: false, motivo: "Só linhas personalizadas podem ser removidas aqui." };
  const usadas = atividadesQueUsamLocal(atividades, localId);
  if (usadas.length) {
    const nomes = usadas.slice(0, 3).map((a) => `"${a.nome}"`).join(", ");
    return {
      ok: false,
      motivo: `A linha "${l.nome}" é usada por ${usadas.length} atividade(s) (${nomes}${usadas.length > 3 ? "…" : ""}). Ajuste-as antes de remover.`,
    };
  }
  return { ok: true, locais: locais.filter((x) => x.id !== localId) };
}

/**
 * Atividades cujo intervalo de pavimentos passaria a incluir a nova linha.
 * Usado para avisar: inserir no meio de uma atividade aumenta seus pavimentos
 * (e muda o ritmo pav/mês).
 */
export function atividadesAtravessadas(locais, atividades, torreId, refLocalId, posicao = "acima") {
  const daTorre = locaisDaTorre(locais, torreId);
  const pos = new Map(daTorre.map((l, i) => [l.id, i]));
  const ref = pos.get(refLocalId);
  if (ref == null) return [];
  // A nova linha fica entre (ref, ref+1) se "acima", ou entre (ref-1, ref) se "abaixo".
  const baixo = posicao === "acima" ? ref : ref - 1;
  const cima = baixo + 1;
  return (atividades || []).filter((a) => {
    if (a.torreId !== torreId) return false;
    const i = pos.get(a.locIniId);
    const f = pos.get(a.locFimId);
    if (i == null || f == null) return false;
    const lo = Math.min(i, f);
    const hi = Math.max(i, f);
    return lo <= baixo && hi >= cima;
  });
}
