import React, { useState } from "react";
import { FONT, ERRO, ORANGE, BLACK } from "../../constants/theme";

const botao = { padding: "8px 14px", borderRadius: 4, fontSize: 12, fontWeight: 700, cursor: "pointer" };

/** Barra fixa: fica na tela até o trabalho pendente chegar ao banco. */
export function AvisoNaoSalvo({ mensagem, rascunhos = [], onTentar, onEntrar, onAbrir }) {
  if (!mensagem && !rascunhos.length) return null;
  const branco = { ...botao, background: "#fff", color: ERRO, border: "none" };
  return (
    <div
      role="alert"
      style={{
        position: "fixed", left: "50%", bottom: 20, transform: "translateX(-50%)", zIndex: 1100,
        maxWidth: "min(760px, 92vw)", background: ERRO, color: "#fff", borderRadius: 6,
        padding: "12px 16px", fontFamily: FONT, fontSize: 13, boxShadow: "0 8px 24px rgba(0,0,0,.3)",
        display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10,
      }}
    >
      {mensagem && <span style={{ flex: "1 1 280px" }}>{mensagem}</span>}
      {mensagem && onTentar && <button style={branco} onClick={onTentar}>Tentar de novo</button>}
      {mensagem && onEntrar && <button style={branco} onClick={onEntrar}>Entrar novamente</button>}
      {rascunhos.length > 0 && (
        <span style={{ flexBasis: "100%" }}>
          Há alterações guardadas neste navegador que ainda não foram para a nuvem. Abra a obra para enviar:
        </span>
      )}
      {rascunhos.map((r) => (
        <button key={r.id} style={branco} onClick={() => onAbrir(r.id)}>{r.nome}</button>
      ))}
    </div>
  );
}

/** A obra aberta aqui foi salva por outra pessoa (ou aba) depois que a carregamos. */
export function ModalConflito({ T, nome, erro, onEscolher }) {
  const [enviando, setEnviando] = useState(false);
  const escolher = async (opcao) => {
    setEnviando(true);
    try {
      await onEscolher(opcao);
    } finally {
      setEnviando(false);
    }
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="conflito-titulo"
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,.65)", zIndex: 9999 }}
    >
      <div
        className="w-full max-w-md rounded-lg p-5 shadow-2xl"
        style={{ background: T.panel, border: `1.5px solid ${T.line}`, fontFamily: FONT, color: T.text }}
      >
        <h3 id="conflito-titulo" className="text-sm font-bold">“{nome}” foi alterada em outro lugar</h3>
        <p className="text-xs mt-2 leading-relaxed">
          Outra pessoa (ou outra aba sua) salvou esta obra depois que você a abriu. Nada foi perdido: escolha o que
          fazer com a sua versão.
        </p>
        {erro && <p role="alert" className="text-xs mt-2 font-semibold" style={{ color: ERRO }}>{erro}</p>}
        <div className="flex flex-col gap-2 mt-4">
          <button
            autoFocus
            disabled={enviando}
            onClick={() => escolher("copia")}
            style={{ ...botao, background: ORANGE, color: BLACK, border: "none" }}
          >
            Salvar a minha como cópia e abrir a versão atual
          </button>
          <button
            disabled={enviando}
            onClick={() => escolher("substituir")}
            style={{ ...botao, background: "transparent", color: ERRO, border: `1px solid ${ERRO}` }}
          >
            Substituir pela minha (apaga o que a outra pessoa salvou)
          </button>
        </div>
      </div>
    </div>
  );
}
