import React, { useMemo, useState } from "react";
import { FONT, LABEL_W, HEADER_H, INK, ORANGE } from "../../constants/theme";
import { iso, hoje, fmtBR } from "../../utils/dateUtils";
import { degrausDaAtividade, fotoDoPredio } from "../../utils/visualizacoesUtils";

const Eixo = ({ meses, chartW }) => (
  <svg width={chartW} height={HEADER_H} style={{ display: "block" }}>
    <rect width={chartW} height={HEADER_H} fill={INK} />
    {meses.map((m, i) => (
      <g key={i}>
        <line x1={m.x0} y1={0} x2={m.x0} y2={HEADER_H} stroke="rgba(255,255,255,0.28)" />
        <text x={(m.x0 + m.x1) / 2} y={28} fill="#fff" fontFamily={FONT} fontSize={12} fontWeight="700" textAnchor="middle">{m.label}</text>
      </g>
    ))}
  </svg>
);

const Rotulos = ({ T, itens, h, destaque = -1 }) => (
  <div className="sticky left-0" style={{ width: LABEL_W, background: T.labelBg, borderRight: `1px solid ${T.line}`, zIndex: 5 }}>
    {itens.map((n, i) => (
      <div key={i} className="px-2 truncate flex items-center text-[11px]" style={{ height: h, color: T.label, borderBottom: `1px solid ${T.line}`, background: i === destaque ? "rgba(254, 80, 0, 0.18)" : undefined }} title={n}>{n}</div>
    ))}
  </div>
);

export const VisualizacoesAlternativas = ({ T, estilo, rows, rowIdx, rowH, xOf, chartW, meses, atividades, selId, onSelecionar, foco = false, exibirRealizado = true, exibirCruzamentos = true, alertas = [], dataFoto: dataFotoProp, setDataFoto: setDataFotoProp }) => {
  const [dataFotoLocal, setDataFotoLocal] = useState(iso(hoje()));
  const dataFoto = dataFotoProp ?? dataFotoLocal;
  const setDataFoto = setDataFotoProp ?? setDataFotoLocal;
  const [dica, setDica] = useState(null); // { a, d, x, y }
  const [alvo, setAlvo] = useState(null); // modo Foco: { x, row }
  const pct = (a) => (exibirRealizado ? Math.min(100, Math.max(0, a.avanco || 0)) / 100 : 0);
  const X = (ms) => xOf(new Date(ms));
  const ativ = useMemo(() => atividades.filter((a) => rowIdx[a.locIniId] != null), [atividades, rowIdx]);

  if (estilo === "predinho") {
    const foto = fotoDoPredio(ativ, rowIdx, rows.length, new Date(dataFoto + "T00:00:00").getTime());
    const legenda = [...new Map(foto.filter(Boolean).map((a) => [a.id, a])).values()];
    return (
      <div className="flex-1 overflow-auto p-4" style={{ background: T.bg }}>
        <div className="flex items-center gap-2 mb-3 text-xs" style={{ color: T.text }}>
          <span className="font-bold">Foto do prédio em</span>
          <input type="date" value={dataFoto} onChange={(e) => e.target.value && setDataFoto(e.target.value)} className="px-2 py-1 rounded" style={{ border: `1px solid ${T.line}`, background: T.input, color: T.text }} />
          <input type="range" aria-label="Linha do tempo" min={meses[0]?.ini.getTime()} max={meses[meses.length - 1]?.fim.getTime()} step={86400000 * 5}
            value={new Date(dataFoto + "T00:00:00").getTime()} onChange={(e) => setDataFoto(iso(new Date(+e.target.value)))} style={{ width: 260, accentColor: ORANGE }} />
          <span style={{ color: T.muted }}>{fmtBR(dataFoto)}</span>
        </div>
        <div className="flex gap-6 items-start">
          <div style={{ width: 280, border: `2px solid ${T.text}`, borderTop: `6px solid ${T.text}` }}>
            {rows.map((r, i) => {
              const a = foto[i];
              return (
                <div key={r.id} className="flex items-center justify-between px-2 text-[10.5px]" title={a ? a.nome : "sem atividade"}
                  onMouseEnter={() => foco && setAlvo({ row: i })} onMouseLeave={() => setAlvo(null)}
                  style={{ height: Math.max(16, Math.min(rowH, 26)), background: a ? a.cor : T.surface, color: a ? "#fff" : T.dim, borderBottom: `1px solid ${T.line}`,
                    outline: foco && alvo?.row === i ? `2px solid ${ORANGE}` : "none", outlineOffset: -2 }}>
                  <span className="truncate">{r.nome}</span>
                  <span className="truncate font-bold ml-2">{a ? `${a.nome}${pct(a) > 0 ? ` (${Math.round(pct(a) * 100)}%)` : ""}` : ""}</span>
                </div>
              );
            })}
          </div>
          <div className="text-xs flex flex-col gap-1" style={{ color: T.text }}>
            <span className="font-bold mb-1">Em andamento</span>
            {legenda.length ? legenda.map((a) => (
              <span key={a.id} className="flex items-center gap-1.5"><i style={{ width: 10, height: 10, background: a.cor, display: "inline-block" }} />{a.nome}</span>
            )) : <span style={{ color: T.dim }}>Nada em execução nesta data.</span>}
          </div>
        </div>
      </div>
    );
  }

  // Tooltip no hover + clique seleciona (abre as especificações); clique no fundo desmarca.
  const interacao = (a, d) => ({
    opacity: selId && selId !== a.id ? 0.35 : 0.9,
    stroke: selId === a.id ? ORANGE : "none",
    strokeWidth: 2,
    style: { cursor: "pointer" },
    onMouseMove: (e) => setDica({ a, d, x: e.clientX, y: e.clientY }),
    onMouseLeave: () => setDica(null),
    onClick: (e) => {
      e.stopPropagation();
      onSelecionar && onSelecionar(a.id);
    },
  });

  const gantt = estilo === "gantt";
  const h = gantt ? 26 : rowH;
  const itens = gantt ? ativ.map((a) => a.nome) : rows.map((r) => r.nome);
  const H = itens.length * h;

  return (
    <div className="flex-1 overflow-auto" style={{ background: T.bg }}>
      <div style={{ width: LABEL_W + chartW }}>
        <div className="flex sticky top-0" style={{ zIndex: 10 }}>
          <div style={{ width: LABEL_W, background: INK }} className="sticky left-0" />
          <Eixo meses={meses} chartW={chartW} />
        </div>
        <div className="flex">
          <Rotulos T={T} itens={itens} h={h} destaque={foco && alvo ? alvo.row : -1} />
          <svg width={chartW} height={H} style={{ display: "block", background: T.surface }} onClick={() => onSelecionar && onSelecionar(null)}
            onMouseMove={(e) => {
              if (!foco) return;
              const rc = e.currentTarget.getBoundingClientRect();
              setAlvo({ x: e.clientX - rc.left, row: Math.max(0, Math.min(itens.length - 1, Math.floor((e.clientY - rc.top) / h))) });
            }}
            onMouseLeave={() => setAlvo(null)}>
            {meses.map((m, i) => <line key={i} x1={m.x0} y1={0} x2={m.x0} y2={H} stroke={T.line} />)}
            {gantt
              ? ativ.map((a, i) => {
                  const x1 = xOf(a.dataIni);
                  const x2 = Math.max(x1 + 3, xOf(a.dataFim));
                  const ri = rowIdx[a.locIniId];
                  const rf = rowIdx[a.locFimId];
                  const d = { ini: new Date(a.dataIni + "T00:00:00").getTime(), fim: new Date(a.dataFim + "T00:00:00").getTime(), rowLo: Math.min(ri, rf), rowHi: Math.max(ri, rf) };
                  return (
                    <g key={a.id}>
                      <rect x={x1} y={i * h + 5} width={x2 - x1} height={h - 10} rx={3} fill={a.cor} {...interacao(a, d)} />
                      {pct(a) > 0 && <rect x={x1} y={i * h + h / 2 - 2} width={(x2 - x1) * pct(a)} height={4} fill="rgba(0,0,0,0.45)" pointerEvents="none" />}
                    </g>
                  );
                })
              : ativ.flatMap((a) =>
                  degrausDaAtividade(a, rowIdx).map((d, k, arr) => {
                    const w = Math.max(2, X(d.fim) - X(d.ini));
                    const feito = Math.min(1, Math.max(0, pct(a) * arr.length - k)); // parte executada deste degrau
                    return (
                      <g key={`${a.id}-${k}`}>
                        <rect x={X(d.ini)} y={d.rowLo * h + 2} width={w} height={(d.rowHi - d.rowLo + 1) * h - 4} fill={a.cor} {...interacao(a, d)} />
                        {feito > 0 && <rect x={X(d.ini)} y={d.rowLo * h + h / 2 - 2} width={w * feito} height={4} fill="rgba(0,0,0,0.45)" pointerEvents="none" />}
                      </g>
                    );
                  })
                )}
            {!gantt && exibirCruzamentos && alertas.map((al) => (
              <g key={al.id} pointerEvents="none">
                <circle cx={al.x} cy={al.y} r={7.5} fill={T.surface} stroke="#C62828" strokeWidth={1.8} />
                <path d={`M${al.x - 3},${al.y - 3} L${al.x + 3},${al.y + 3} M${al.x + 3},${al.y - 3} L${al.x - 3},${al.y + 3}`} stroke="#C62828" strokeWidth={1.8} />
              </g>
            ))}
            {foco && alvo && (
              <g pointerEvents="none">
                <rect x={0} y={alvo.row * h} width={chartW} height={h} fill={ORANGE} opacity={0.1} />
                <line x1={alvo.x} y1={0} x2={alvo.x} y2={H} stroke={ORANGE} strokeWidth={1.2} strokeDasharray="3 3" />
              </g>
            )}
          </svg>
        </div>
      </div>
      {dica && (
        <div className="fixed pointer-events-none px-2.5 py-1.5 rounded-lg text-[11px] shadow-lg"
          style={{ left: dica.x + 14, top: dica.y + 14, zIndex: 60, background: INK, color: "#fff", maxWidth: 260 }}>
          <div className="font-bold flex items-center gap-1.5">
            <i style={{ width: 9, height: 9, background: dica.a.cor, display: "inline-block", borderRadius: 2 }} />
            {dica.a.nome}
          </div>
          <div style={{ opacity: 0.8 }}>
            {dica.d.rowLo === dica.d.rowHi ? rows[dica.d.rowLo]?.nome : `${rows[dica.d.rowHi]?.nome} → ${rows[dica.d.rowLo]?.nome}`}
            {" · "}{fmtBR(iso(new Date(dica.d.ini)))} → {fmtBR(iso(new Date(dica.d.fim)))}
          </div>
          <div style={{ opacity: 0.6, marginTop: 2 }}>Clique para ver as especificações</div>
        </div>
      )}
    </div>
  );
};
