/* ─── Histórico de Desfazer / Refazer (Ctrl+Z / Ctrl+Y) ─────────
 * Lógica pura (sem React) para ser testável em Node.
 * Guarda "fotos" (referências imutáveis) do projeto. Como o app sempre
 * atualiza o projeto de forma imutável, cada foto custa praticamente nada.
 */

export const HISTORICO_LIMITE = 50;
// Alterações em sequência rápida (digitação, arraste) viram um único passo.
export const HISTORICO_AGRUPAR_MS = 600;

export function criarHistorico() {
  return { passado: [], futuro: [], ultimoEm: 0, grupo: null };
}

/**
 * Registra que o projeto mudou de `anterior` para o estado atual.
 * @param {object} hist      histórico atual
 * @param {object} anterior  projeto ANTES da mudança
 * @param {object} opts      { agora: ms, grupo: qualquer valor que identifique uma interação
 *                            contínua (ex.: o arraste em curso), limite }
 *
 * Agrupa num único passo:
 *  - mudanças do MESMO grupo (todo o arraste de uma linha = 1 Ctrl+Z);
 *  - mudanças sem grupo que chegam em sequência rápida (digitação).
 * Um grupo novo sempre abre um passo novo, mesmo logo após outra mudança.
 */
export function registrarMudanca(hist, anterior, opts = {}) {
  const agora = opts.agora ?? Date.now();
  const limite = opts.limite ?? HISTORICO_LIMITE;
  const grupo = opts.grupo ?? null;
  const mesmoGrupo = grupo != null && grupo === hist.grupo;
  const rapidoSemGrupo = grupo == null && hist.grupo == null && agora - hist.ultimoEm < HISTORICO_AGRUPAR_MS;
  const agrupar = hist.passado.length > 0 && (mesmoGrupo || rapidoSemGrupo);

  if (agrupar) {
    // Mantém o "antes" mais antigo do grupo; só limpa o refazer.
    return { passado: hist.passado, futuro: [], ultimoEm: agora, grupo };
  }
  const passado = [...hist.passado, anterior];
  if (passado.length > limite) passado.splice(0, passado.length - limite);
  return { passado, futuro: [], ultimoEm: agora, grupo };
}

/** Desfaz: retorna { hist, projeto } ou null se não houver o que desfazer. */
export function desfazer(hist, atual) {
  if (!hist.passado.length) return null;
  const projeto = hist.passado[hist.passado.length - 1];
  return {
    projeto,
    hist: { passado: hist.passado.slice(0, -1), futuro: [atual, ...hist.futuro], ultimoEm: 0, grupo: null },
  };
}

/** Refaz: retorna { hist, projeto } ou null se não houver o que refazer. */
export function refazer(hist, atual) {
  if (!hist.futuro.length) return null;
  const [projeto, ...resto] = hist.futuro;
  return {
    projeto,
    hist: { passado: [...hist.passado, atual], futuro: resto, ultimoEm: 0, grupo: null },
  };
}

/** Identifica o atalho de teclado: "desfazer" | "refazer" | null. */
export function atalhoHistorico(e) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = String(e.key || "").toLowerCase();
  if (k === "z") return e.shiftKey ? "refazer" : "desfazer";
  if (k === "y" && !e.shiftKey) return "refazer";
  return null;
}
