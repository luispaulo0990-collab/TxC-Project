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

/* ─── Exportação das visualizações (mesmos formatos do TxC: Excel e PNG) ─── */
const br = (ms) => new Date(ms).toLocaleDateString("pt-BR");
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const NOMES_ESTILO = { gantt: "Gantt", escadinha: "Escadinha", predinho: "Prédinho" };

/** Linhas da aba extra do Excel para a visualização atual. */
export function tabelaDaVisualizacao(estilo, atividades, rows, rowIdx, dataMs) {
  const ativ = atividades.filter((a) => rowIdx[a.locIniId] != null);
  if (estilo === "gantt") {
    return ativ.map((a) => ({ Atividade: a.nome, Início: br(t(a.dataIni)), Fim: br(t(a.dataFim)), "Duração (dias corridos)": Math.round((t(a.dataFim) - t(a.dataIni)) / DIA) + 1 }));
  }
  if (estilo === "escadinha") {
    return ativ.flatMap((a) =>
      degrausDaAtividade(a, rowIdx).map((d) => ({
        Atividade: a.nome,
        Pavimento: d.rowLo === d.rowHi ? rows[d.rowLo]?.nome : `${rows[d.rowHi]?.nome} → ${rows[d.rowLo]?.nome}`,
        Início: br(d.ini),
        Fim: br(d.fim),
      }))
    );
  }
  const foto = fotoDoPredio(ativ, rowIdx, rows.length, dataMs);
  return rows.map((r, i) => ({ Pavimento: r.nome, [`Em andamento em ${br(dataMs)}`]: foto[i]?.nome || "—" }));
}

/** SVG autônomo (rótulos + eixo + desenho) para gerar o PNG da visualização. */
export function svgDaVisualizacao({ estilo, atividades, rows, rowIdx, rowH, xOf, chartW, meses, dataMs, titulo, cores }) {
  const C = { fundo: "#FFFFFF", texto: "#1A1A1A", linha: "#E3E3E3", cab: "#1A1A1A", ...cores };
  const F = "Inter, Arial, sans-serif";
  const ativ = atividades.filter((a) => rowIdx[a.locIniId] != null);
  const L = 220, TOP = 44, PAD = 20;

  if (estilo === "predinho") {
    const foto = fotoDoPredio(ativ, rowIdx, rows.length, dataMs);
    const h = Math.max(16, Math.min(rowH, 26)), W = 520, larg = 300;
    const legenda = [...new Map(foto.filter(Boolean).map((a) => [a.id, a])).values()];
    const H = TOP + Math.max(rows.length * h, legenda.length * 18) + PAD * 2 + 8;
    let s = `<rect width="${W + PAD * 2 + 200}" height="${H}" fill="${C.fundo}"/>`;
    s += `<text x="${PAD}" y="${PAD + 12}" font-family="${F}" font-size="14" font-weight="700" fill="${C.texto}">${esc(titulo)} — Prédinho em ${br(dataMs)}</text>`;
    s += `<rect x="${PAD - 2}" y="${TOP - 6}" width="${larg + 4}" height="${rows.length * h + 8}" fill="none" stroke="${C.texto}" stroke-width="2"/>`;
    rows.forEach((r, i) => {
      const a = foto[i], y = TOP + i * h;
      s += `<rect x="${PAD}" y="${y}" width="${larg}" height="${h}" fill="${a ? a.cor : C.fundo}" stroke="${C.linha}"/>`;
      s += `<text x="${PAD + 6}" y="${y + h / 2 + 4}" font-family="${F}" font-size="10.5" fill="${a ? "#fff" : C.texto}">${esc(r.nome)}</text>`;
      if (a) s += `<text x="${PAD + larg - 6}" y="${y + h / 2 + 4}" font-family="${F}" font-size="10.5" font-weight="700" fill="#fff" text-anchor="end">${esc(a.nome)}</text>`;
    });
    legenda.forEach((a, k) => {
      const y = TOP + k * 18;
      s += `<rect x="${PAD + larg + 24}" y="${y}" width="10" height="10" fill="${a.cor}"/><text x="${PAD + larg + 40}" y="${y + 9}" font-family="${F}" font-size="11" fill="${C.texto}">${esc(a.nome)}</text>`;
    });
    const Wt = W + PAD * 2 + 200;
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${Wt}" height="${H}">${s}</svg>`, width: Wt, height: H };
  }

  const gantt = estilo === "gantt";
  const h = gantt ? 26 : rowH;
  const itens = gantt ? ativ.map((a) => a.nome) : rows.map((r) => r.nome);
  const corpo = itens.length * h, HDR = 32;
  const W = PAD * 2 + L + chartW, H = TOP + HDR + corpo + PAD;
  const ox = PAD + L, oy = TOP + HDR;
  let s = `<rect width="${W}" height="${H}" fill="${C.fundo}"/>`;
  s += `<text x="${PAD}" y="${PAD + 12}" font-family="${F}" font-size="14" font-weight="700" fill="${C.texto}">${esc(titulo)} — ${NOMES_ESTILO[estilo] || estilo}</text>`;
  s += `<rect x="${PAD}" y="${TOP}" width="${L + chartW}" height="${HDR}" fill="${C.cab}"/>`;
  meses.forEach((m) => {
    s += `<line x1="${ox + m.x0}" y1="${TOP}" x2="${ox + m.x0}" y2="${oy + corpo}" stroke="${C.linha}"/>`;
    s += `<text x="${ox + (m.x0 + m.x1) / 2}" y="${TOP + 21}" font-family="${F}" font-size="11" font-weight="700" fill="#fff" text-anchor="middle">${esc(m.label)}</text>`;
  });
  itens.forEach((n, i) => {
    s += `<line x1="${PAD}" y1="${oy + (i + 1) * h}" x2="${W - PAD}" y2="${oy + (i + 1) * h}" stroke="${C.linha}"/>`;
    s += `<text x="${PAD + 6}" y="${oy + i * h + h / 2 + 4}" font-family="${F}" font-size="11" fill="${C.texto}">${esc(String(n).slice(0, 34))}</text>`;
  });
  if (gantt) {
    ativ.forEach((a, i) => {
      const x1 = xOf(a.dataIni), x2 = Math.max(x1 + 3, xOf(a.dataFim));
      s += `<rect x="${ox + x1}" y="${oy + i * h + 5}" width="${x2 - x1}" height="${h - 10}" rx="3" fill="${a.cor}"/>`;
    });
  } else {
    ativ.forEach((a) =>
      degrausDaAtividade(a, rowIdx).forEach((d) => {
        const x1 = xOf(new Date(d.ini)), x2 = xOf(new Date(d.fim));
        s += `<rect x="${ox + x1}" y="${oy + d.rowLo * h + 2}" width="${Math.max(2, x2 - x1)}" height="${(d.rowHi - d.rowLo + 1) * h - 4}" fill="${a.cor}" opacity="0.9"/>`;
      })
    );
  }
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${s}</svg>`, width: W, height: H };
}
