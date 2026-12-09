/* Dados das visualizações alternativas (Gantt, Escadinha, Prédinho), derivados das linhas do TxC. */
const DIA = 86400000;
const t = (s) => new Date(s + "T00:00:00").getTime();

/** Escadinha: um bloco por pavimento, dividindo o período da atividade igualmente entre os pavimentos. */
export function degrausDaAtividade(a, rowIdx) {
  const i = rowIdx[a.locIniId];
  const f = rowIdx[a.locFimId];
  if (i == null || f == null) return [];
  const ini = t(a.dataIni);
  const fim = Math.max(ini + DIA, t(a.dataFim));
  if (a.modo === "BLOCO") return [{ ini, fim, rowLo: Math.min(i, f), rowHi: Math.max(i, f) }];
  const n = Math.abs(f - i) + 1;
  const passo = (fim - ini) / n;
  const dir = f >= i ? 1 : -1;
  return Array.from({ length: n }, (_, k) => ({ ini: ini + k * passo, fim: ini + (k + 1) * passo, rowLo: i + dir * k, rowHi: i + dir * k }));
}

/** Prédinho: para cada linha (índice), a atividade em andamento na data (a mais recente que começou). */
export function fotoDoPredio(atividades, rowIdx, nRows, dataMs) {
  const out = Array(nRows).fill(null);
  for (const a of atividades) {
    for (const d of degrausDaAtividade(a, rowIdx)) {
      if (dataMs < d.ini || dataMs >= d.fim) continue;
      for (let r = d.rowLo; r <= d.rowHi; r++) {
        if (!out[r] || out[r].ini < d.ini) out[r] = { atividade: a, ini: d.ini };
      }
    }
  }
  return out.map((x) => x?.atividade || null);
}
