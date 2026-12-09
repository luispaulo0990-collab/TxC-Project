// scripts/test_fase2_ux.mjs
// Testes da Fase 2 de UX: marcos, ocultar meses passados (escala de tempo) e linhas personalizadas.
import { construirMeses, xDeData, dataDeX } from "../src/utils/timelineUtils.js";
import { resolverMarcos, sincronizarDatasMarcos, novoMarco } from "../src/utils/marcosUtils.js";
import {
  inserirLinhaPersonalizada,
  removerLinhaPersonalizada,
  atividadesAtravessadas,
  locaisDaTorre,
  TIPO_PERSONALIZADO,
} from "../src/utils/estruturaUtils.js";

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
const isoL = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

console.log("\n1. ESCALA DE TEMPO (base de 'ocultar meses passados')");
{
  const px = 4.2;
  const meses = construirMeses(new Date(2026, 0, 10), new Date(2026, 11, 5), px);
  assert(meses.length === 12 && meses[0].label === "jan/26" && meses[11].label === "dez/26", "Monta 12 meses jan/26..dez/26");
  assert(meses.every((m, i) => m.dias === 20 && m.xDia === i * 20), "Cada mês ocupa 20 dias de largura");

  // Comportamento idêntico ao anterior dentro do eixo
  const formulaAntiga = (d) => {
    const m = meses.find((x) => x.ano === d.getFullYear() && x.mes === d.getMonth());
    return Math.round((m.xDia + Math.min(m.dias, Math.max(1, d.getDate())) - 1) * px);
  };
  const amostras = [new Date(2026, 0, 1), new Date(2026, 3, 15), new Date(2026, 6, 31), new Date(2026, 11, 20)];
  assert(amostras.every((d) => xDeData(meses, px, d) === formulaAntiga(d)), "Datas dentro do eixo: mesma posição de antes");
  assert(xDeData(meses, px, new Date(2027, 2, 1)) === meses[11].x1, "Data depois do eixo: continua presa no fim (como antes)");

  // Ida e volta dentro do eixo
  for (const d of [new Date(2026, 1, 3), new Date(2026, 8, 17)]) {
    assert(isoL(dataDeX(meses, px, xDeData(meses, px, d))) === isoL(d), `Ida e volta X↔data: ${isoL(d)}`);
  }

  // Eixo começando no mês atual (meses passados ocultos): datas anteriores ficam à esquerda (x < 0)
  const mesesOcultos = construirMeses(new Date(2026, 5, 1), new Date(2026, 11, 31), px);
  const xMaio10 = xDeData(mesesOcultos, px, new Date(2026, 4, 10));
  assert(xMaio10 === Math.round((-20 + 9) * px), "10/mai com eixo começando em jun: x negativo na mesma escala");
  const xJan1 = xDeData(mesesOcultos, px, new Date(2026, 0, 1));
  assert(xJan1 === Math.round(-5 * 20 * px), "01/jan com eixo em jun: 5 meses à esquerda");
  const xDez25 = xDeData(mesesOcultos, px, new Date(2025, 11, 1));
  assert(xDez25 === Math.round(-6 * 20 * px), "Atravessa a virada do ano corretamente");

  // A inclinação de uma linha que começou no passado é preservada
  const ini = new Date(2026, 2, 1);
  const fim = new Date(2026, 8, 1);
  const larguraCompleta = xDeData(meses, px, fim) - xDeData(meses, px, ini);
  const larguraOculta = xDeData(mesesOcultos, px, fim) - xDeData(mesesOcultos, px, ini);
  assert(larguraCompleta === larguraOculta, "Linha que começou no passado mantém o mesmo comprimento/inclinação");

  // dataDeX à esquerda do eixo (arrastar atividade que começou em mês oculto)
  for (const d of [new Date(2026, 4, 10), new Date(2026, 4, 1), new Date(2026, 0, 20), new Date(2025, 10, 7)]) {
    const volta = dataDeX(mesesOcultos, px, xDeData(mesesOcultos, px, d));
    assert(isoL(volta) === isoL(d), `Ida e volta à esquerda do eixo: ${isoL(d)}`);
  }

  // Varredura: todos os zooms do app (1.2 a 16 px/dia), todos os dias "de grade" do mês,
  // com e sem meses ocultos, e arrastes de 7 dias (xOf + 7*px).
  let falhas = 0;
  let casos = 0;
  for (const pxZ of [1.2, 1.5, 2.2, 3.4, 4.2, 5.25, 6.56, 8.2, 10.25, 12.8, 16]) {
    for (const [a, b] of [[new Date(2025, 0, 1), new Date(2027, 11, 1)], [new Date(2026, 5, 1), new Date(2027, 11, 1)]]) {
      const ms = construirMeses(a, b, pxZ);
      for (let mes = 0; mes < 24; mes++) {
        for (let dia = 1; dia <= 20; dia++) {
          const d = new Date(2025, 6 + mes, dia);
          const x = xDeData(ms, pxZ, d);
          casos++;
          if (isoL(dataDeX(ms, pxZ, x)) !== isoL(d)) falhas++;
          // arrastar 7 dias de grade cai 7 dias de grade adiante
          const destino = dataDeX(ms, pxZ, x + 7 * pxZ);
          const dEsperado = dia + 7 <= 20 ? new Date(d.getFullYear(), d.getMonth(), dia + 7) : new Date(d.getFullYear(), d.getMonth() + 1, dia + 7 - 20);
          if (isoL(destino) !== isoL(dEsperado)) falhas++;
        }
      }
    }
  }
  assert(falhas === 0, `Ida e volta X↔data e arraste de 7 dias em todos os zooms (${casos} casos, ${falhas} falhas)`);
}

console.log("\n2. MARCOS");
{
  const proj = {
    atividades: [
      { id: "a1", nome: "Estrutura", dataIni: "2026-03-02", dataFim: "2026-09-15" },
      { id: "a2", nome: "Alvenaria", dataIni: "2026-05-04", dataFim: "2026-11-20" },
    ],
    marcos: [
      novoMarco({ id: "m1", nome: "Entrega", data: "2027-02-10" }),
      novoMarco({ id: "m2", nome: "Topo", data: "2026-01-01", vinculo: { atividadeId: "a1", ponto: "fim" } }),
      novoMarco({ id: "m3", nome: "Início alvenaria", data: "2026-01-01", vinculo: { atividadeId: "a2", ponto: "inicio" } }),
      novoMarco({ id: "m4", nome: "Órfão", data: "2026-07-07", vinculo: { atividadeId: "apagada", ponto: "fim" } }),
    ],
  };
  const r = Object.fromEntries(resolverMarcos(proj).map((m) => [m.id, m]));
  assert(r.m1.dataResolvida === "2027-02-10", "Marco de data fixa usa a data digitada");
  assert(r.m2.dataResolvida === "2026-09-15" && r.m2.atividadeNome === "Estrutura", "Marco vinculado ao FIM usa o fim da atividade");
  assert(r.m3.dataResolvida === "2026-05-04", "Marco vinculado ao INÍCIO usa o início da atividade");
  assert(r.m4.dataResolvida === "2026-07-07" && r.m4.vinculoQuebrado, "Atividade excluída: marco fica na última data e avisa");

  // Atividade muda -> marco acompanha
  const proj2 = { ...proj, atividades: proj.atividades.map((a) => (a.id === "a1" ? { ...a, dataFim: "2026-10-30" } : a)) };
  assert(resolverMarcos(proj2).find((m) => m.id === "m2").dataResolvida === "2026-10-30", "Mover a atividade move o marco");

  // Obras antigas / dados estranhos não quebram
  assert(resolverMarcos({}).length === 0, "Obra sem 'marcos' não quebra");
  assert(resolverMarcos({ marcos: [null, { id: "x" }, { id: "y", data: "lixo" }] }).length === 0, "Marcos inválidos são ignorados");
  assert(resolverMarcos({ marcos: [{ id: "old", data: "2026-04-01", cor: "#f00" }] })[0].dataResolvida === "2026-04-01", "Formato antigo (sem vínculo) funciona");

  // Sincronização antes de excluir atividade
  const sinc = sincronizarDatasMarcos(proj.marcos, proj.atividades);
  assert(sinc.find((m) => m.id === "m2").data === "2026-09-15", "Sincroniza a data guardada do marco vinculado");
  assert(sinc.find((m) => m.id === "m1") === proj.marcos[0], "Marco de data fixa não é recriado");
  assert(sincronizarDatasMarcos(sinc, proj.atividades) === sinc, "Sem mudança: devolve o mesmo array (sem passo vazio no Ctrl+Z)");
  assert(sincronizarDatasMarcos(undefined, proj.atividades) === undefined, "Obra sem marcos: não cria campo");
}

console.log("\n3. LINHAS PERSONALIZADAS");
{
  // Torre de teste: Fundação, Térreo, 1º..10º, Cobertura, Tampa (ordem 0 = base)
  const torreId = "t1";
  const nomes = [["Fundação", "FUNDACAO"], ["Térreo", "TERREO"]];
  for (let i = 1; i <= 10; i++) nomes.push([`${i}º Pavimento`, "TIPO"]);
  nomes.push(["Cobertura", "COBERTURA"], ["Tampa cobertura", "TECNICO"]);
  const locaisT1 = nomes.map(([nome, tipo], ordem) => ({ id: `l${ordem}`, torreId, nome, tipo, ordem }));
  const p = {
    locais: locaisT1,
    atividades: [
      { id: "a1", torreId, nome: "Estrutura", locIniId: "l0", locFimId: "l12" },
      { id: "a2", torreId, nome: "Alvenaria", locIniId: "l2", locFimId: "l11" },
      { id: "a3", torreId, nome: "Fundação", locIniId: "l0", locFimId: "l0" },
      { id: "a4", torreId, nome: "Térreo e 1º", locIniId: "l1", locFimId: "l2" },
    ],
  };
  const outraTorre = { id: "t2", nome: "Torre 2" };
  const locaisOutra = [
    { id: "o0", torreId: "t2", nome: "Térreo", tipo: "TERREO", ordem: 0 },
    { id: "o1", torreId: "t2", nome: "1º", tipo: "TIPO", ordem: 1 },
  ];
  const locais0 = [...p.locais, ...locaisOutra];
  const base = locaisDaTorre(locais0, torreId);
  const fundacao = base.find((l) => l.tipo === "FUNDACAO");
  const tampa = base[base.length - 1];

  // Infra abaixo da fundação
  let locais = inserirLinhaPersonalizada(locais0, { id: "infra", torreId, nome: "Infra", refLocalId: fundacao.id, posicao: "abaixo" });
  let t = locaisDaTorre(locais, torreId);
  assert(t[0].id === "infra" && t[0].tipo === TIPO_PERSONALIZADO, "Infra entra abaixo da fundação (base da torre)");
  assert(t.length === base.length + 1, "Torre ganha exatamente 1 linha");
  assert(t.every((l, i) => l.ordem === i), "Ordem renumerada 0..n-1 sem buracos");
  assert(base.every((l, i) => t[i + 1].id === l.id), "Ordem relativa das linhas existentes é mantida");

  // Elevadores acima da tampa
  locais = inserirLinhaPersonalizada(locais, { id: "elev", torreId, nome: "Elevadores", refLocalId: tampa.id, posicao: "acima" });
  t = locaisDaTorre(locais, torreId);
  assert(t[t.length - 1].id === "elev", "Elevadores entra acima da tampa (topo da torre)");
  assert(locaisDaTorre(locais, "t2").every((l, i) => l === locaisOutra[i]), "Outra torre não é alterada");
  assert(inserirLinhaPersonalizada(locais0, { id: "z", torreId, nome: "  ", refLocalId: tampa.id }).some((l) => l.nome === "Linha personalizada"), "Nome vazio recebe nome padrão");

  // Aviso de atividades atravessadas
  const terreo = base.find((l) => l.tipo === "TERREO");
  const atravessa = atividadesAtravessadas(locais0, p.atividades, torreId, terreo.id, "acima");
  const esperado = p.atividades.filter((a) => {
    const i = base.findIndex((l) => l.id === a.locIniId);
    const f = base.findIndex((l) => l.id === a.locFimId);
    const ti = base.findIndex((l) => l.id === terreo.id);
    return Math.min(i, f) <= ti && Math.max(i, f) >= ti + 1;
  });
  assert(atravessa.length === esperado.length, `Detecta atividades que passam pela posição (${atravessa.length})`);
  assert(atividadesAtravessadas(locais0, p.atividades, torreId, tampa.id, "acima").length === 0, "Acima do topo: nenhuma atividade atravessada");

  // Remoção
  const r1 = removerLinhaPersonalizada(locais, p.atividades, "elev");
  assert(r1.ok && !r1.locais.some((l) => l.id === "elev"), "Remove linha personalizada sem uso");
  const usando = [{ id: "x", nome: "Elevador", locIniId: "elev", locFimId: "elev" }];
  const r2 = removerLinhaPersonalizada(locais, usando, "elev");
  assert(!r2.ok && /Elevador/.test(r2.motivo), "Bloqueia remover linha usada por atividade, com o motivo");
  const r3 = removerLinhaPersonalizada(locais, [], fundacao.id);
  assert(!r3.ok, "Não remove linhas padrão (Fundação etc.) por aqui");
}

console.log(`\nRESULTADO: ${ok}/${total} testes da Fase 2 passaram.`);
if (ok !== total) {
  console.error("HÁ FALHAS NA FASE 2.");
  process.exit(1);
}
