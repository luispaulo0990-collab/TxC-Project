/* ─── Marcos (linhas verticais de data no gráfico TxC) ─────────
 * Um marco tem data própria OU fica vinculado ao início/fim de uma atividade.
 *
 * Formato salvo em proj.marcos[]:
 *   { id, nome, cor, data: "AAAA-MM-DD",
 *     vinculo: null | { atividadeId, ponto: "inicio" | "fim" } }
 *
 * Marcos vinculados acompanham a atividade: se ela mudar, o marco anda junto.
 * `data` guarda a última data conhecida, usada se a atividade for excluída.
 */

export const MARCO_COR_PADRAO = "#7C3AED";

export function novoMarco({ id, nome = "Novo marco", cor = MARCO_COR_PADRAO, data, vinculo = null }) {
  return { id, nome, cor, data, vinculo };
}

/**
 * Resolve a data de cada marco.
 * @returns {Array<{...marco, dataResolvida: string|null, vinculoQuebrado: boolean, atividadeNome: string|null}>}
 */
export function resolverMarcos(proj) {
  const marcos = Array.isArray(proj?.marcos) ? proj.marcos : [];
  const atividades = Array.isArray(proj?.atividades) ? proj.atividades : [];
  return marcos
    .filter((m) => m && typeof m === "object")
    .map((m) => {
      const v = m.vinculo;
      if (v && v.atividadeId) {
        const a = atividades.find((x) => x.id === v.atividadeId);
        if (a) {
          const d = v.ponto === "inicio" ? a.dataIni : a.dataFim;
          return { ...m, dataResolvida: d || m.data || null, vinculoQuebrado: false, atividadeNome: a.nome };
        }
        return { ...m, dataResolvida: m.data || null, vinculoQuebrado: true, atividadeNome: null };
      }
      return { ...m, dataResolvida: m.data || null, vinculoQuebrado: false, atividadeNome: null };
    })
    .filter((m) => m.dataResolvida && !Number.isNaN(new Date(m.dataResolvida + "T00:00:00").getTime()));
}

/**
 * Atualiza o campo `data` dos marcos vinculados com a data atual da atividade.
 * Assim, se a atividade for excluída depois, o marco fica na última posição conhecida.
 * Retorna o MESMO array se nada mudou (evita re-render e passo vazio no Ctrl+Z).
 */
export function sincronizarDatasMarcos(marcos, atividades) {
  if (!Array.isArray(marcos) || !marcos.length) return marcos;
  let mudou = false;
  const out = marcos.map((m) => {
    const v = m?.vinculo;
    if (!v?.atividadeId) return m;
    const a = (atividades || []).find((x) => x.id === v.atividadeId);
    if (!a) return m;
    const d = v.ponto === "inicio" ? a.dataIni : a.dataFim;
    if (!d || d === m.data) return m;
    mudou = true;
    return { ...m, data: d };
  });
  return mudou ? out : marcos;
}
