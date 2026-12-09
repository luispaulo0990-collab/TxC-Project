/* ─── Escala de Tempo do Gráfico TxC (eixo X) ──────────────────
 * Cada mês ocupa 20 "dias" de largura (4 semanas de 5 dias úteis).
 * Lógica pura (sem React), usada pelo App e pelos testes em Node.
 */

const MESES_ABR = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Monta a lista de meses exibidos entre t0 e t1. */
export function construirMeses(t0, t1, pxPerDay) {
  const out = [];
  let cur = new Date(t0.getFullYear(), t0.getMonth(), 1);
  let acumuladoDias = 0;

  while (cur <= t1) {
    const ano = cur.getFullYear();
    const mesIdx = cur.getMonth(); // 0 = jan, 11 = dez
    // Todos os meses (inclusive dezembro e janeiro) exibem 4 semanas de 5 dias = 20 dias.
    // O planejador decide se planeja ou não atividades no fim/início de ano.
    const numSemanas = 4;
    const diasMes = numSemanas * 5;

    const semanas = [];
    for (let s = 0; s < numSemanas; s++) {
      semanas.push({
        n: s + 1,
        diaOffset: s * 5,
        xDia: acumuladoDias + s * 5,
        dias: 5,
        d: new Date(ano, mesIdx, s * 5 + 1),
      });
    }

    out.push({
      ano,
      mes: mesIdx,
      label: `${MESES_ABR[mesIdx]}/${String(ano).slice(2)}`,
      dias: diasMes,
      xDia: acumuladoDias,
      x0: acumuladoDias * pxPerDay,
      x1: (acumuladoDias + diasMes) * pxPerDay,
      ini: new Date(ano, mesIdx, 1),
      fim: new Date(ano, mesIdx, diasMes),
      semanas,
    });

    acumuladoDias += diasMes;
    cur = new Date(ano, mesIdx + 1, 1);
  }
  return out;
}

/** Data → posição X em pixels. */
export function xDeData(meses, pxPerDay, dateObj) {
  if (!dateObj || !meses.length) return 0;
  if (isNaN(dateObj.getTime())) return 0;
  const ano = dateObj.getFullYear();
  const mes = dateObj.getMonth();
  const dia = dateObj.getDate();

  const m = meses.find((item) => item.ano === ano && item.mes === mes);
  if (!m) {
    if (ano < meses[0].ano || (ano === meses[0].ano && mes < meses[0].mes)) {
      // Antes do primeiro mês exibido (ex.: meses passados ocultos): continua a mesma
      // escala para a esquerda (x negativo). O SVG recorta, e linhas que começaram
      // no passado mantêm a inclinação correta.
      const mesesAntes = (meses[0].ano - ano) * 12 + (meses[0].mes - mes);
      const diasMes0 = meses[0].dias;
      const offsetDia = Math.min(diasMes0, Math.max(1, dia)) - 1;
      return Math.round((meses[0].xDia - mesesAntes * diasMes0 + offsetDia) * pxPerDay);
    }
    return meses[meses.length - 1].x1;
  }

  const diaNoMes = Math.min(m.dias, Math.max(1, dia));
  return Math.round((m.xDia + diaNoMes - 1) * pxPerDay);
}

/** Posição X em pixels → data (sem ajuste de fim de semana). */
export function dataDeX(meses, pxPerDay, xPixels) {
  const px = Math.max(0.1, pxPerDay);
  // xDeData arredonda para pixel inteiro (erro de até ±0,5px). Compensa aqui para que
  // dataDeX(xDeData(d)) === d — sem isso, um clique parado numa linha podia puxar a
  // data 1 dia para trás.
  const diaBruto = (xPixels + 0.5) / px;
  if (diaBruto < meses[0].xDia) {
    // À esquerda do primeiro mês exibido (meses passados ocultos): mesma escala.
    const diasMes0 = meses[0].dias;
    const recuo = meses[0].xDia - diaBruto;
    const mesesAntes = Math.ceil(recuo / diasMes0);
    const offsetDia = Math.max(0, Math.min(diasMes0 - 1, Math.floor(mesesAntes * diasMes0 - recuo)));
    return new Date(meses[0].ano, meses[0].mes - mesesAntes, offsetDia + 1);
  }
  const diaTotal = Math.max(0, diaBruto);
  const m = meses.find((item) => diaTotal >= item.xDia && diaTotal < item.xDia + item.dias) || meses[meses.length - 1];
  const offsetDia = Math.max(0, Math.min(m.dias - 1, Math.floor(diaTotal - m.xDia)));
  return new Date(m.ano, m.mes, offsetDia + 1);
}
