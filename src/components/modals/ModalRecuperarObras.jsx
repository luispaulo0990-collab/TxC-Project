import React, { useEffect, useState } from "react";
import { Modal } from "../common/Modal";
import { ORANGE } from "../../constants/theme";
import { apiClient } from "../../utils/apiClient";

/* Lista as obras excluídas (cópia guardada pelo histórico do banco) e recupera com um clique. */
export const ModalRecuperarObras = ({ T, onClose, onRecuperada }) => {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(null);

  const carregar = () =>
    apiClient
      .obrasExcluidas()
      .then((l) => setLista([...l].sort((a, b) => (a.excluida_em < b.excluida_em ? 1 : -1))))
      .catch((e) => setErro(e.message));

  useEffect(() => {
    carregar();
  }, []);

  const recuperar = async (item) => {
    setOcupado(item.historico_id);
    setErro("");
    try {
      const msg = await apiClient.restaurarObraExcluida(item.historico_id);
      await onRecuperada(msg);
      await carregar();
    } catch (e) {
      setErro(e.message);
    }
    setOcupado(null);
  };

  return (
    <Modal T={T} titulo="Recuperar obras excluídas" onClose={onClose} maxWidth="max-w-lg">
      <p className="text-xs mb-3" style={{ color: T.muted }}>
        Toda obra excluída tem uma cópia guardada no banco. Ao recuperar, ela volta para Suas Obras (fora de pastas).
      </p>
      {erro && (
        <p className="text-xs mb-3" style={{ color: "#C62828" }}>
          {erro.includes("obras_excluidas") || erro.includes("restaurar_obra_excluida")
            ? "Recuperação ainda não instalada no banco: rode supabase/migration_recuperar_obras.sql no SQL Editor."
            : erro}
        </p>
      )}
      {lista === null && !erro && <p className="text-xs" style={{ color: T.muted }}>Carregando…</p>}
      {lista?.length === 0 && <p className="text-xs" style={{ color: T.muted }}>Nenhuma obra excluída para recuperar.</p>}
      <div style={{ maxHeight: 360, overflowY: "auto" }}>
        {lista?.map((o) => (
          <div
            key={o.historico_id}
            className="flex items-center justify-between gap-3 py-2"
            style={{ borderBottom: `1px solid ${T.line}` }}
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{o.nome || "Sem nome"}</div>
              <div className="text-xs" style={{ color: T.muted }}>
                {o.n_atividades} atividades · excluída em {new Date(o.excluida_em).toLocaleString("pt-BR")}
              </div>
            </div>
            <button
              type="button"
              disabled={ocupado !== null}
              onClick={() => recuperar(o)}
              className="px-3 py-1.5 text-xs font-bold rounded disabled:opacity-50"
              style={{ background: ORANGE, color: "#fff", flexShrink: 0 }}
            >
              {ocupado === o.historico_id ? "Recuperando…" : "Recuperar"}
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
};
