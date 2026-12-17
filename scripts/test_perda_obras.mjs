// scripts/test_perda_obras.mjs
// Garante que o trabalho de uma obra não se perde: rascunho local, conflito entre usuários e cópia.
import assert from "node:assert/strict";

const mem = {};
globalThis.localStorage = Object.defineProperties(mem, {
  getItem: { value: (k) => mem[k] ?? null },
  setItem: { value: (k, v) => { mem[k] = String(v); } },
  removeItem: { value: (k) => { delete mem[k]; } },
});
globalThis.sessionStorage = globalThis.localStorage;

const { gravarRascunho, lerRascunho, confirmarRascunho, listarRascunhos, removerRascunho, removerRascunhosDaObra, assumirRascunho, duplicarObra } =
  await import("../src/utils/rascunhoUtils.js");

const obra = (n) => ({ id: "o1", nome: "Obra", atividades: [{ id: "a1", nome: n }], marcos: [{ id: "m1", atividadeId: "a1" }] });

// Rascunho só sai quando o banco confirma exatamente aquela versão
gravarRascunho(obra("v1"), "t0");
assert.deepEqual(listarRascunhos(), [{ id: "o1", nome: "Obra" }]);
gravarRascunho(obra("v2"), "t0"); // editou durante o envio da v1
confirmarRascunho(obra("v1"), "t1");
assert.equal(lerRascunho("o1").dados.atividades[0].nome, "v2");
assert.equal(lerRascunho("o1").base, "t1");
confirmarRascunho(obra("v2"), "t2");
assert.equal(lerRascunho("o1"), null);
removerRascunho("o1");

// Rascunho de outra aba: sobrevive ao salvamento desta, aparece na lista e pode ser retomado
const outraAba = "lob:rascunho:o1:outra-aba";
localStorage.setItem(outraAba, JSON.stringify({ dados: obra("da outra aba"), base: "t0" }));
gravarRascunho(obra("v3"), "t2");
confirmarRascunho(obra("v3"), "t3");
assert.ok(localStorage.getItem(outraAba));
assert.equal(listarRascunhos().length, 1);
const retomado = assumirRascunho("o1");
assert.equal(retomado.dados.atividades[0].nome, "da outra aba");
assert.equal(retomado.base, "t0"); // base antiga: se o banco mudou, vira conflito em vez de sobrescrever
assert.equal(localStorage.getItem(outraAba), null);
assert.ok(lerRascunho("o1"));
removerRascunhosDaObra("o1");
assert.equal(listarRascunhos().length, 0);

// Cópia: ids novos, vínculos preservados
const c = duplicarObra(obra("x"), "Cópia");
assert.notEqual(c.id, "o1");
assert.notEqual(c.atividades[0].id, "a1");
assert.equal(c.marcos[0].atividadeId, c.atividades[0].id);

// Servidor falso com a mesma regra de versão do repositório
const { apiClient } = await import("../src/utils/apiClient.js");
let banco = { updated_at: "t0", nome: "de ninguém" };
let n = 0;
globalThis.fetch = async (url, opts) => {
  const base = new URL(url, "http://x").searchParams.get("base");
  if (base && base !== banco.updated_at) return new Response("{}", { status: 409 });
  await new Promise((r) => setTimeout(r, 5));
  banco = { updated_at: `s${++n}`, nome: JSON.parse(opts.body).nome };
  return new Response(JSON.stringify(banco), { status: 200 });
};
apiClient.definirVersaoDaObra("o1", "t0");
// Dois salvamentos seguidos do mesmo usuário não conflitam entre si
await Promise.all([apiClient.salvarProjeto({ id: "o1", nome: "A" }), apiClient.salvarProjeto({ id: "o1", nome: "B" })]);
assert.equal(banco.nome, "B");
// Outra pessoa salvou: o meu envio é recusado e não apaga o dela
banco = { updated_at: "outra", nome: "trabalho do colega" };
await assert.rejects(apiClient.salvarProjeto({ id: "o1", nome: "C" }), { code: "CONFLITO" });
assert.equal(banco.nome, "trabalho do colega");
// Só sobrescreve quando a pessoa escolhe
await apiClient.salvarProjeto({ id: "o1", nome: "C" }, null, { forcar: true });
assert.equal(banco.nome, "C");

console.log("test_perda_obras: OK");
process.exit(0);
