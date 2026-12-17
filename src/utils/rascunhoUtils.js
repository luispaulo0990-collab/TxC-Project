/* ─── Rascunhos: alterações de obra que ainda não chegaram ao banco ───
 * Ficam no navegador até o servidor confirmar o salvamento. Formato:
 * { dados: obra, base: updated_at da versão do banco em que a edição começou }
 * A chave inclui a aba: duas abas com a mesma obra não apagam o rascunho uma da outra.
 */
import { uid } from "./dateUtils.js";

const PREFIXO = "lob:rascunho:";
const ABA = uid();
const chave = (id) => `${PREFIXO}${id}:${ABA}`;
const chavesDaObra = (id) => Object.keys(localStorage).filter((k) => k.startsWith(`${PREFIXO}${id}:`));
const ler = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};

/** Retorna false se o navegador não conseguiu guardar (ex.: armazenamento cheio). */
export function gravarRascunho(dados, base) {
  try {
    localStorage.setItem(chave(dados.id), JSON.stringify({ dados, base: base || null }));
    return true;
  } catch (e) {
    console.error("Não foi possível guardar o rascunho da obra:", e);
    return false;
  }
}

/** Rascunho desta aba. */
export const lerRascunho = (id) => ler(chave(id));

/** Pega um rascunho da obra deixado por qualquer aba e passa a ser o desta. */
export function assumirRascunho(id) {
  const proprio = lerRascunho(id);
  if (proprio) return proprio;
  try {
    for (const k of chavesDaObra(id)) {
      const r = ler(k);
      if (!r?.dados) continue;
      // Apaga antes de regravar: com o armazenamento cheio não cabem os dois
      const texto = localStorage.getItem(k);
      localStorage.removeItem(k);
      if (!gravarRascunho(r.dados, r.base)) localStorage.setItem(k, texto);
      return r;
    }
  } catch {}
  return null;
}

export function removerRascunho(id) {
  try {
    localStorage.removeItem(chave(id));
  } catch {}
}

/** Obra excluída: descarta os rascunhos de todas as abas. */
export function removerRascunhosDaObra(id) {
  try {
    chavesDaObra(id).forEach((k) => localStorage.removeItem(k));
  } catch {}
}

/** O servidor confirmou `salvo`: apaga o rascunho, ou só atualiza a base se já houver edição mais nova. */
export function confirmarRascunho(salvo, novaBase) {
  const r = lerRascunho(salvo.id);
  if (!r) return;
  if (JSON.stringify(r.dados) === JSON.stringify(salvo)) removerRascunho(salvo.id);
  else gravarRascunho(r.dados, novaBase);
}

export function listarRascunhos() {
  try {
    const porObra = new Map();
    for (const k of Object.keys(localStorage).filter((k) => k.startsWith(PREFIXO))) {
      const d = ler(k)?.dados;
      if (d?.id) porObra.set(d.id, { id: d.id, nome: d.nome || "Sem nome" });
    }
    return [...porObra.values()];
  } catch {
    return [];
  }
}

/** Cópia com ids novos na obra e nas atividades (vínculos internos preservados), para não disputar linhas no banco. */
export function duplicarObra(obra, nome) {
  let texto = JSON.stringify(obra);
  for (const id of [obra.id, ...(obra.atividades || []).map((a) => a.id)]) {
    texto = texto.replaceAll(JSON.stringify(id), JSON.stringify(uid()));
  }
  return { ...JSON.parse(texto), nome };
}
