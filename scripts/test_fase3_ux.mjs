// Testes da Fase 3: dados de Escadinha e Prédinho.
import { degrausDaAtividade, fotoDoPredio, tabelaDaVisualizacao, svgDaVisualizacao } from "../src/utils/visualizacoesUtils.js";
let ok = 0, total = 0;
const assert = (c, m) => { total++; if (c) { ok++; console.log(`  [PASS] ${m}`); } else { console.error(`  [FAIL] ${m}`); process.exitCode = 1; } };
const rowIdx = { top: 0, r1: 1, r2: 2, base: 3 }; // índice 0 = topo
const linha = { id: "a", modo: "LINHA", locIniId: "base", locFimId: "top", dataIni: "2026-01-01", dataFim: "2026-01-05" };
const bloco = { id: "b", modo: "BLOCO", locIniId: "r2", locFimId: "r1", dataIni: "2026-01-02", dataFim: "2026-01-10" };
const d = degrausDaAtividade(linha, rowIdx);
assert(d.length === 4, "Linha de 4 pavimentos vira 4 degraus");
assert(d[0].rowLo === 3 && d[3].rowLo === 0, "Degraus sobem da base ao topo");
assert(Math.abs(d[3].fim - new Date("2026-01-05T00:00:00").getTime()) < 1, "Último degrau termina no fim da atividade");
const db = degrausDaAtividade(bloco, rowIdx);
assert(db.length === 1 && db[0].rowLo === 1 && db[0].rowHi === 2, "Bloco vira um retângulo só");
assert(degrausDaAtividade({ ...linha, locIniId: "x" }, rowIdx).length === 0, "Pavimento inexistente não quebra");
const ms = (s) => new Date(s + "T00:00:00").getTime();
const f = fotoDoPredio([linha, bloco], rowIdx, 4, ms("2026-01-01"));
assert(f[3]?.id === "a" && f[0] === null, "Prédinho no 1º dia: só a base com a linha");
const f2 = fotoDoPredio([linha, bloco], rowIdx, 4, ms("2026-01-03"));
assert(f2[2]?.id === "b" && f2[1]?.id === "a", "Bloco aparece no pavimento dele; onde há duas, prevalece a que começou mais tarde");
assert(fotoDoPredio([linha], rowIdx, 4, ms("2027-01-01")).every((x) => x === null), "Data fora: prédio vazio");
// Exportação (Excel e PNG) das visualizações
const rows = [{ nome: "Topo" }, { nome: "R1" }, { nome: "R2" }, { nome: "Base <B>" }];
const ativs = [{ ...linha, nome: "Alvenaria", cor: "#f00" }, { ...bloco, nome: "Gesso & Forro", cor: "#0f0" }];
const tg = tabelaDaVisualizacao("gantt", ativs, rows, rowIdx, 0);
assert(tg.length === 2 && tg[0].Atividade === "Alvenaria" && tg[0]["Duração (dias corridos)"] === 5, "Excel Gantt: uma linha por atividade com duração");
const te = tabelaDaVisualizacao("escadinha", ativs, rows, rowIdx, 0);
assert(te.length === 5 && te[0].Pavimento === "Base <B>" && te[4].Pavimento === "R2 → R1", "Excel Escadinha: um degrau por linha, bloco como faixa");
const tp = tabelaDaVisualizacao("predinho", ativs, rows, rowIdx, ms("2026-01-01"));
assert(tp.length === 4 && Object.values(tp[3])[1] === "Alvenaria" && Object.values(tp[0])[1] === "—", "Excel Prédinho: atividade por pavimento na data");
const meses = [{ x0: 0, x1: 200, label: "jan/26" }];
const xOf = (d) => ((typeof d === "string" ? ms(d) : d.getTime()) - ms("2026-01-01")) / 86400000 * 10;
for (const estilo of ["gantt", "escadinha", "predinho"]) {
  const r = svgDaVisualizacao({ estilo, atividades: ativs, rows, rowIdx, rowH: 30, xOf, chartW: 200, meses, dataMs: ms("2026-01-03"), titulo: "Obra <X>" });
  assert(r.svg.startsWith("<svg") && r.width > 0 && r.height > 0 && !r.svg.includes("<X>") && !r.svg.includes("<B>") && (estilo === "escadinha" || r.svg.includes("&amp;")), `PNG ${estilo}: SVG válido, com texto escapado`);
}
console.log(`\nRESULTADO: ${ok}/${total} testes da Fase 3 passaram.`);
if (ok !== total) process.exit(1);
