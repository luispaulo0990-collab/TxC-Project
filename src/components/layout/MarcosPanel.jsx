// src/components/layout/MarcosPanel.jsx
// Aba "Marcos" da barra lateral: cadastro de linhas verticais de data no gráfico TxC.
import React from "react";
import { Flag, Plus, Trash2, Link2, AlertTriangle } from "lucide-react";
import { ORANGE, NUM } from "../../constants/theme";
import { uid, iso, hoje, fmtBR, D } from "../../utils/dateUtils";
import { resolverMarcos, novoMarco, MARCO_COR_PADRAO } from "../../utils/marcosUtils";

const CORES_MARCO = [MARCO_COR_PADRAO, "#FE5000", "#0EA5E9", "#16A34A", "#DC2626", "#1A1817"];

export const MarcosPanel = ({ T, proj, setProj, podeEditar = true }) => {
  const marcos = Array.isArray(proj?.marcos) ? proj.marcos : [];
  const resolvidos = resolverMarcos(proj);
  const porId = Object.fromEntries(resolvidos.map((m) => [m.id, m]));
  const atividades = (proj?.atividades || []).slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
  const nomeTorre = (torreId) => proj?.torres?.find((t) => t.id === torreId)?.nome || "";
  const variasTorres = (proj?.torres?.length || 0) > 1;

  const atualizar = (id, patch) =>
    setProj((p) => ({ ...p, marcos: (p.marcos || []).map((m) => (m.id === id ? { ...m, ...patch } : m)) }));

  const adicionar = () =>
    setProj((p) => ({
      ...p,
      marcos: [...(p.marcos || []), novoMarco({ id: uid(), nome: `Marco ${(p.marcos || []).length + 1}`, data: iso(hoje()) })],
    }));

  const remover = (id) => setProj((p) => ({ ...p, marcos: (p.marcos || []).filter((m) => m.id !== id) }));

  // "data" = data fixa; "inicio"/"fim" = vinculado à atividade
  const modoDe = (m) => (m.vinculo?.atividadeId ? m.vinculo.ponto || "fim" : "data");

  const mudarModo = (m, modo) => {
    if (modo === "data") {
      const r = porId[m.id];
      atualizar(m.id, { vinculo: null, data: r?.dataResolvida || m.data || iso(hoje()) });
      return;
    }
    const atividadeId = m.vinculo?.atividadeId || atividades[0]?.id;
    if (!atividadeId) return;
    const a = atividades.find((x) => x.id === atividadeId);
    atualizar(m.id, {
      vinculo: { atividadeId, ponto: modo },
      data: (modo === "inicio" ? a?.dataIni : a?.dataFim) || m.data,
    });
  };

  const mudarAtividade = (m, atividadeId) => {
    const a = atividades.find((x) => x.id === atividadeId);
    const ponto = m.vinculo?.ponto || "fim";
    atualizar(m.id, {
      vinculo: { atividadeId, ponto },
      data: (ponto === "inicio" ? a?.dataIni : a?.dataFim) || m.data,
    });
  };

  const campo = {
    background: T.panel,
    border: `1px solid ${T.line}`,
    color: T.text,
    borderRadius: 6,
    fontSize: 11,
    padding: "4px 6px",
    width: "100%",
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
      <p className="text-[11px] mb-2" style={{ color: T.muted, lineHeight: 1.35 }}>
        Marcos aparecem como linhas verticais no gráfico. A data pode ser fixa ou acompanhar o início/fim de uma
        atividade.
      </p>

      {podeEditar && (
        <button
          type="button"
          onClick={adicionar}
          className="w-full py-2 mb-2 text-xs flex items-center justify-center gap-1.5 font-bold rounded-lg transition-all hover:brightness-110 cursor-pointer shadow-xs"
          style={{ background: ORANGE, color: "#fff" }}
        >
          <Plus size={13} /> Novo marco
        </button>
      )}

      {!marcos.length && (
        <div className="text-[11px] text-center py-6" style={{ color: T.dim }}>
          Nenhum marco cadastrado nesta obra.
        </div>
      )}

      {marcos.map((m) => {
        const r = porId[m.id];
        const modo = modoDe(m);
        return (
          <div
            key={m.id}
            className="mb-2 p-2.5 rounded-xl"
            style={{ border: `1px solid ${T.line}`, background: T.raised, borderLeft: `4px solid ${m.cor || ORANGE}` }}
          >
            <div className="flex items-center gap-1.5">
              <Flag size={12} style={{ color: m.cor || ORANGE, flexShrink: 0 }} />
              <input
                aria-label="Nome do marco"
                value={m.nome || ""}
                readOnly={!podeEditar}
                onChange={(e) => atualizar(m.id, { nome: e.target.value })}
                className="flex-1 min-w-0 text-xs bg-transparent outline-none font-bold"
                style={{ color: T.text }}
              />
              {podeEditar && (
                <button type="button" onClick={() => remover(m.id)} title="Excluir marco" className="p-1 hover:opacity-75 cursor-pointer">
                  <Trash2 size={12} style={{ color: T.dim }} />
                </button>
              )}
            </div>

            <div className="mt-1" style={{ ...NUM, fontSize: 10.5, color: T.muted }}>
              {r ? fmtBR(D(r.dataResolvida)) : "sem data"}
              {r?.atividadeNome && (
                <span title="Acompanha a atividade">
                  {" "}
                  · <Link2 size={10} style={{ display: "inline", verticalAlign: "-1px" }} /> {r.atividadeNome}
                </span>
              )}
            </div>
            {r?.vinculoQuebrado && (
              <div className="mt-1 flex items-center gap-1 text-[10.5px]" style={{ color: "#C62828" }}>
                <AlertTriangle size={11} /> Atividade excluída: marco fixado na última data.
              </div>
            )}

            {podeEditar && (
              <div className="mt-2 flex flex-col gap-1.5">
                <select aria-label="Como definir a data" value={modo} onChange={(e) => mudarModo(m, e.target.value)} style={campo}>
                  <option value="data">Data fixa</option>
                  <option value="inicio" disabled={!atividades.length}>Início de uma atividade</option>
                  <option value="fim" disabled={!atividades.length}>Fim de uma atividade</option>
                </select>

                {modo === "data" ? (
                  <input
                    type="date"
                    aria-label="Data do marco"
                    value={m.data || ""}
                    onChange={(e) => e.target.value && atualizar(m.id, { data: e.target.value })}
                    style={campo}
                  />
                ) : (
                  <select
                    aria-label="Atividade vinculada"
                    value={m.vinculo?.atividadeId || ""}
                    onChange={(e) => mudarAtividade(m, e.target.value)}
                    style={campo}
                  >
                    {r?.vinculoQuebrado && <option value={m.vinculo?.atividadeId}>(atividade excluída)</option>}
                    {atividades.map((a) => (
                      <option key={a.id} value={a.id}>
                        {variasTorres ? `${nomeTorre(a.torreId)} · ` : ""}
                        {a.nome}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-1">
                  {CORES_MARCO.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Cor ${c}`}
                      onClick={() => atualizar(m.id, { cor: c })}
                      className="w-4 h-4 rounded-full cursor-pointer"
                      style={{ background: c, outline: (m.cor || ORANGE) === c ? `2px solid ${T.text}` : "none", outlineOffset: 1 }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
