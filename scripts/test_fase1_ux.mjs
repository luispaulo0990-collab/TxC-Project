// scripts/test_fase1_ux.mjs
// Testes da Fase 1 de UX: velocidade/inclinação, desfazer/refazer e texto arrastável.
import { D, iso, calcularDiasProdutivos, calcularDataFimPorRitmo, isDiaProdutivo } from "../src/utils/dateUtils.js";
import {
  criarHistorico,
  registrarMudanca,
  desfazer,
  refazer,
  atalhoHistorico,
  HISTORICO_LIMITE,
} from "../src/utils/historyUtils.js";
import { posicaoRotulo, moverRotuloAoLongoDaLinha } from "../src/utils/geometryUtils.js";

let ok = 0;
let total = 0;
function assert(cond, msg) {
  total++;
  if (cond) {
    ok++;
    console.log(`  [PASS] ${msg}`);
  } else {
    console.error(`  [FAIL] ${msg}`);
    process.exitCode = 1;
  }
}

const DIAS_MES = 20;
const ritmoDe = (ini, fim, nLoc) => (nLoc / Math.max(1, calcularDiasProdutivos(ini, fim))) * DIAS_MES;

console.log("\n1. VELOCIDADE / INCLINAÇÃO");
{
  const ini = D("2026-03-02"); // segunda-feira
  for (const nLoc of [5, 12, 27]) {
    for (const alvo of [1, 2, 3, 4]) {
      const fim = calcularDataFimPorRitmo(ini, null, nLoc, alvo, DIAS_MES);
      const r = ritmoDe(ini, fim, nLoc);
      assert(Math.abs(r - alvo) < 0.1, `nLoc=${nLoc}, pedido ${alvo} pav/mês -> exibido ${r.toFixed(2)} (dif < 0.1)`);
      assert(isDiaProdutivo(fim), `nLoc=${nLoc}, ritmo ${alvo}: data final cai em dia útil (${iso(fim)})`);
    }
  }

  // Botões +/-: aplicar o ritmo exibido + delta deve ir na direção certa
  const nLoc = 27;
  let fim = calcularDataFimPorRitmo(ini, null, nLoc, 3, DIAS_MES);
  const r0 = ritmoDe(ini, fim, nLoc);
  const fimMais = calcularDataFimPorRitmo(ini, fim, nLoc, r0 + 0.1, DIAS_MES);
  assert(ritmoDe(ini, fimMais, nLoc) > r0, "+0.1 aumenta o ritmo (linha mais inclinada)");
  const fimMenos = calcularDataFimPorRitmo(ini, fim, nLoc, r0 - 0.5, DIAS_MES);
  assert(ritmoDe(ini, fimMenos, nLoc) < r0, "-0.5 diminui o ritmo");

  // Arredondamento que não mudaria a data: o botão ainda deve ter efeito
  const fim1 = calcularDataFimPorRitmo(ini, null, 1, 4, DIAS_MES); // 5 dias úteis
  const fim1b = calcularDataFimPorRitmo(ini, fim1, 1, 4.1, DIAS_MES);
  assert(iso(fim1b) !== iso(fim1), "+0.1 numa linha curta ainda move a data (não fica 'travado')");
  assert(ritmoDe(ini, fim1b, 1) > ritmoDe(ini, fim1, 1), "e move na direção certa");

  // Pedir o ritmo que já está aplicado não muda nada
  const fimIgual = calcularDataFimPorRitmo(ini, fim, nLoc, r0, DIAS_MES);
  assert(iso(fimIgual) === iso(fim), "Pedir o mesmo ritmo mantém a data final");

  // Regressão do bug: antes, pedir 4 pav/mês resultava em ~5.6 exibido
  const fimAntigo = new Date(ini);
  fimAntigo.setDate(fimAntigo.getDate() + Math.round((nLoc * DIAS_MES) / 4));
  assert(ritmoDe(ini, fimAntigo, nLoc) > 5, "Confirma o bug antigo (dias corridos geravam ritmo > 5 ao pedir 4)");
}

console.log("\n2. DESFAZER / REFAZER");
{
  const p0 = { id: "obra", v: 0 };
  const p1 = { id: "obra", v: 1 };
  const p2 = { id: "obra", v: 2 };
  const p3 = { id: "obra", v: 3 };
  let h = criarHistorico();
  h = registrarMudanca(h, p0, { agora: 1000 });
  h = registrarMudanca(h, p1, { agora: 5000 });
  assert(h.passado.length === 2, "Duas mudanças espaçadas = dois passos");

  let r = desfazer(h, p2);
  assert(r.projeto === p1 && r.hist.futuro[0] === p2, "Ctrl+Z volta para o estado anterior");
  r = desfazer(r.hist, r.projeto);
  assert(r.projeto === p0, "Ctrl+Z de novo volta mais um passo");
  assert(desfazer(r.hist, r.projeto) === null, "Sem mais passos: nada a desfazer");
  r = refazer(r.hist, r.projeto);
  assert(r.projeto === p1, "Ctrl+Y refaz");
  r = refazer(r.hist, r.projeto);
  assert(r.projeto === p2 && refazer(r.hist, r.projeto) === null, "Ctrl+Y até o fim e para");

  // Nova edição depois de desfazer apaga o "refazer"
  let h2 = desfazer(h, p2).hist;
  h2 = registrarMudanca(h2, p1, { agora: 9000 });
  assert(h2.futuro.length === 0, "Editar após desfazer limpa o refazer");

  // Agrupamento: digitação rápida vira 1 passo
  let h3 = criarHistorico();
  h3 = registrarMudanca(h3, p0, { agora: 1000 });
  h3 = registrarMudanca(h3, p1, { agora: 1200 });
  h3 = registrarMudanca(h3, p2, { agora: 1400 });
  assert(h3.passado.length === 1 && h3.passado[0] === p0, "Mudanças rápidas seguidas = 1 passo (guarda o estado mais antigo)");

  // Arraste: mesmo grupo = 1 passo, mesmo se lento; grupo novo = passo novo
  const arraste1 = {};
  const arraste2 = {};
  let h4 = criarHistorico();
  h4 = registrarMudanca(h4, p0, { agora: 1000, grupo: arraste1 });
  h4 = registrarMudanca(h4, p1, { agora: 9000, grupo: arraste1 });
  assert(h4.passado.length === 1, "Um arraste inteiro (mesmo lento) = 1 passo");
  h4 = registrarMudanca(h4, p2, { agora: 9100, grupo: arraste2 });
  assert(h4.passado.length === 2 && h4.passado[1] === p2, "Novo arraste logo em seguida = passo separado");
  h4 = registrarMudanca(h4, p3, { agora: 9200 });
  assert(h4.passado.length === 3, "Edição comum logo após um arraste = passo separado");

  // Limite
  let h5 = criarHistorico();
  for (let i = 0; i < HISTORICO_LIMITE + 10; i++) h5 = registrarMudanca(h5, { v: i }, { agora: i * 10000 });
  assert(h5.passado.length === HISTORICO_LIMITE, `Histórico limitado a ${HISTORICO_LIMITE} passos`);
  assert(h5.passado[0].v === 10, "Descarta os passos mais antigos");

  // Atalhos
  assert(atalhoHistorico({ ctrlKey: true, key: "z" }) === "desfazer", "Ctrl+Z = desfazer");
  assert(atalhoHistorico({ ctrlKey: true, key: "Z", shiftKey: true }) === "refazer", "Ctrl+Shift+Z = refazer");
  assert(atalhoHistorico({ ctrlKey: true, key: "y" }) === "refazer", "Ctrl+Y = refazer");
  assert(atalhoHistorico({ metaKey: true, key: "z" }) === "desfazer", "Cmd+Z (Mac) = desfazer");
  assert(atalhoHistorico({ key: "z" }) === null, "Z sozinho não faz nada");
  assert(atalhoHistorico({ ctrlKey: true, altKey: true, key: "z" }) === null, "Ctrl+Alt+Z não é capturado");
}

console.log("\n3. TEXTO ARRASTÁVEL NA LINHA");
{
  assert(posicaoRotulo({}) === 0.5, "Sem posição salva, o texto fica no meio (comportamento atual)");
  assert(posicaoRotulo({ rotuloPos: null }) === 0.5, "rotuloPos nulo = meio");
  assert(posicaoRotulo({ rotuloPos: "x" }) === 0.5, "rotuloPos inválido = meio");
  assert(posicaoRotulo({ rotuloPos: 0.8 }) === 0.8, "Usa a posição salva");
  assert(posicaoRotulo({ rotuloPos: 2 }) === 0.95, "Posição fora da linha é limitada ao fim");
  assert(posicaoRotulo({ rotuloPos: -1 }) === 0.05, "Posição fora da linha é limitada ao início");

  // Linha de 200px na horizontal e 100px para cima
  const lx = 200;
  const ly = -100;
  const r = moverRotuloAoLongoDaLinha(0.5, 40, -20, lx, ly);
  assert(Math.abs(r - 0.7) < 1e-9, "Arrastar 20% ao longo da linha move o texto 20%");
  const rPerp = moverRotuloAoLongoDaLinha(0.5, 20, 40, lx, ly);
  assert(Math.abs(rPerp - 0.5) < 1e-9, "Arrastar perpendicular à linha não move o texto");
  assert(moverRotuloAoLongoDaLinha(0.5, 5000, -2500, lx, ly) === 0.95, "Não passa da ponta final");
  assert(moverRotuloAoLongoDaLinha(0.5, -5000, 2500, lx, ly) === 0.05, "Não passa da ponta inicial");
  assert(moverRotuloAoLongoDaLinha(0.4, 10, 10, 0, 0) === 0.4, "Linha de comprimento zero não quebra");
}

console.log(`\nRESULTADO: ${ok}/${total} testes da Fase 1 passaram.`);
if (ok !== total) {
  console.error("HÁ FALHAS NA FASE 1.");
  process.exit(1);
}
