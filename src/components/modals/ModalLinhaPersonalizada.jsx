import React, { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Modal } from "../common/Modal";
import { Campo } from "../common/Campo";
import { ORANGE } from "../../constants/theme";
import { locaisDaTorre, atividadesAtravessadas } from "../../utils/estruturaUtils";

const SUGESTOES = ["Infra", "Elevadores", "Fachada", "Casa de máquinas", "Reservatório", "Área comum"];

export const ModalLinhaPersonalizada = ({ T, proj, torreId, onClose, onOk }) => {
  // Lista de cima para baixo, como aparece no gráfico
  const locais = useMemo(() => locaisDaTorre(proj?.locais, torreId).reverse(), [proj?.locais, torreId]);
  const [nome, setNome] = useState("");
  const [refLocalId, setRefLocalId] = useState(locais[0]?.id || "");
  const [posicao, setPosicao] = useState("acima");

  const atravessadas = useMemo(
    () => atividadesAtravessadas(proj?.locais, proj?.atividades, torreId, refLocalId, posicao),
    [proj?.locais, proj?.atividades, torreId, refLocalId, posicao]
  );

  const nomeOk = nome.trim().length > 0;
  const estilo = { border: `1px solid ${T.line}`, background: T.input, color: T.text };

  return (
    <Modal T={T} titulo="Nova linha personalizada" onClose={onClose}>
      <p className="text-xs mb-3" style={{ color: T.muted }}>
        Cria uma faixa a mais no eixo vertical desta torre (ex.: Infra abaixo da fundação, Elevadores acima da tampa).
      </p>

      <Campo T={T} label="Nome da linha">
        <input
          autoFocus
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Ex.: Elevadores"
          className="w-full text-xs px-2 py-1.5 outline-none"
          style={estilo}
        />
      </Campo>
      <div className="flex flex-wrap gap-1 mb-3 -mt-1">
        {SUGESTOES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setNome(s)}
            className="px-2 py-0.5 text-[10.5px] rounded-full cursor-pointer hover:brightness-95"
            style={{ border: `1px solid ${T.line}`, background: T.raised, color: T.text }}
          >
            {s}
          </button>
        ))}
      </div>

      <Campo T={T} label="Posição">
        <div className="flex gap-1.5">
          <select
            aria-label="Acima ou abaixo"
            value={posicao}
            onChange={(e) => setPosicao(e.target.value)}
            className="text-xs px-2 py-1.5 outline-none"
            style={estilo}
          >
            <option value="acima">Acima de</option>
            <option value="abaixo">Abaixo de</option>
          </select>
          <select
            aria-label="Linha de referência"
            value={refLocalId}
            onChange={(e) => setRefLocalId(e.target.value)}
            className="flex-1 min-w-0 text-xs px-2 py-1.5 outline-none"
            style={estilo}
          >
            {locais.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nome}
              </option>
            ))}
          </select>
        </div>
      </Campo>

      {atravessadas.length > 0 && (
        <div
          className="mb-3 p-2 rounded text-[11px] flex gap-1.5"
          style={{ background: "rgba(254, 80, 0, 0.08)", border: "1px solid rgba(254, 80, 0, 0.3)", color: T.text }}
        >
          <AlertTriangle size={13} style={{ color: ORANGE, flexShrink: 0, marginTop: 1 }} />
          <span>
            {atravessadas.length} atividade(s) passam por esta posição e ganharão mais um pavimento (o ritmo pav/mês
            muda). Ex.: {atravessadas.slice(0, 2).map((a) => a.nome).join(", ")}.
          </span>
        </div>
      )}

      <button
        type="button"
        disabled={!nomeOk}
        onClick={() => onOk({ nome: nome.trim(), refLocalId, posicao })}
        className="w-full py-2 text-xs font-bold transition-all hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ background: ORANGE, color: "#fff" }}
      >
        Criar linha
      </button>
    </Modal>
  );
};
