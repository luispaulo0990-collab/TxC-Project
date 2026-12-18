import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";

import { THEME, FONT, BLACK, DIAS_MES, LABEL_W, HEADER_H } from "./constants/theme";
import { construirMeses, xDeData, dataDeX } from "./utils/timelineUtils";
import { inserirLinhaPersonalizada, removerLinhaPersonalizada } from "./utils/estruturaUtils";
import { resolverMarcos, sincronizarDatasMarcos } from "./utils/marcosUtils";
import { criarHistorico, registrarMudanca, desfazer, refazer, atalhoHistorico } from "./utils/historyUtils";
import { D, iso, addDays, diffDays, uid, hoje, fmtBR, calcularDiasProdutivos, ajustarFimDeSemanaParaSegunda, calcularDataFimPorRitmo } from "./utils/dateUtils";
import { segIntersect, posicaoRotulo, moverRotuloAoLongoDaLinha } from "./utils/geometryUtils";
import { gravarRascunho, assumirRascunho, removerRascunho, removerRascunhosDaObra, confirmarRascunho, listarRascunhos, duplicarObra } from "./utils/rascunhoUtils";
import { buildSVG, exportarPNG, exportarExcel, exportarModeloReplanejamento } from "./utils/exportUtils";
import { processarArquivoImportacao, aplicarImportacaoAoProjeto, exportarModeloAtividades, exportarModeloAvanco, gerarCorAleatoria } from "./utils/importUtils";
import { calcularStatusAtividade } from "./utils/statusUtils";

import { SidebarNav } from "./components/layout/SidebarNav";
import { Sidebar } from "./components/layout/Sidebar";
import { PropertiesPanel } from "./components/layout/PropertiesPanel";
import { StatusBar } from "./components/layout/StatusBar";
import { FlowlineChart } from "./components/chart/FlowlineChart";
import { Resumo } from "./components/views/Resumo";
import { MetasView } from "./components/views/MetasView";
import { MacrofluxoView } from "./components/views/MacrofluxoView";
import { AvancoView } from "./components/views/AvancoView";
import { HistogramaView } from "./components/views/HistogramaView";
import { ModalApontarAvanco } from "./components/modals/ModalApontarAvanco";

import { ModalImportMenu } from "./components/modals/ModalImportMenu";
import { ModalImportar } from "./components/modals/ModalImportar";
import { ModalExport } from "./components/modals/ModalExport";
import { VisualizacoesAlternativas } from "./components/chart/VisualizacoesAlternativas";
import { tabelaDaVisualizacao, svgDaVisualizacao, NOMES_ESTILO } from "./utils/visualizacoesUtils";
import { ModalGerar } from "./components/modals/ModalGerar";
import { ModalLinhaPersonalizada } from "./components/modals/ModalLinhaPersonalizada";
import { ModalReplicar } from "./components/modals/ModalReplicar";
import { ModalAbrir } from "./components/modals/ModalAbrir";
import { ModalReplanejamento } from "./components/modals/ModalReplanejamento";
import { ModalNovaObra } from "./components/modals/ModalNovaObra";
import { ModalRecuperarObras } from "./components/modals/ModalRecuperarObras";
import { ModalAplicarMacrofluxo } from "./components/modals/ModalAplicarMacrofluxo";
import { HomeScreen } from "./components/views/HomeScreen";
import { AuthScreen } from "./components/views/AuthScreen";
import { gerarAtividadesDoMacrofluxo, auditarIncoerenciasPredecessoras, getModelosPadraoMacrofluxo } from "./utils/macrofluxoUtils";
import { apiClient } from "./utils/apiClient";
import { obterSessao, logout, supabasePublic, obterPerfilUsuario } from "./utils/supabaseClient";
import { lerRetornoLoginDaUrl, concluirLoginMicrosoft } from "./utils/authMicrosoft";
import { usePermissao } from "./hooks/usePermissao";
import { ModalConfirmarExclusao } from "./components/modals/ModalConfirmarExclusao";
import { AvisoNaoSalvo, ModalConflito } from "./components/modals/ObraNaoSalva";
import { NovidadesTour } from "./components/modals/NovidadesTour";
import { Loader2, Download } from "lucide-react";

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [erroLogin, setErroLogin] = useState("");
  const [tela, setTela] = useState("home"); // "home" | "editor"
  const [proj, setProj] = useState(null);
  const [selId, setSelId] = useState(null);
  const [modalConfirmacao, setModalConfirmacao] = useState(null);
  const [pxPerDay, setPxPerDay] = useState(4.2);
  const [rowH, setRowH] = useState(30);
  const [snapWeek] = useState(false);
  const [tab, setTab] = useState("atividades");
  const [filtroTorre, setFiltroTorre] = useState("TODAS");
  const [salvos, setSalvos] = useState([]);
  const [pastas, setPastas] = useState([]);
  const [vinculosPasta, setVinculosPasta] = useState({});
  const [macrofluxos, setMacrofluxos] = useState([]);
  const [status, setStatus] = useState("");
  const [modal, setModal] = useState(null);
  const [modalApontar, setModalApontar] = useState(null);
  const [collapsed, setCollapsed] = useState({});
  const [showProps, setShowProps] = useState(true);
  const [showActivities, setShowActivities] = useState(true);
  const [tema, setTema] = useState("claro");
  const [vista, setVista] = useState("grafico"); // grafico | avanco | histograma | resumo | metas | macrofluxo
  const [exibirRealizado, setExibirRealizado] = useState(true);
  const [exibirCruzamentos, setExibirCruzamentos] = useState(true);
  const [telaCheia, setTelaCheia] = useState(false);
  const [estiloGrafico, setEstiloGrafico] = useState("txc"); // txc | gantt | escadinha | predinho
  const [dataFoto, setDataFoto] = useState(() => iso(hoje())); // data do Prédinho (tela e exportação)

  // ─── Modo Tela Cheia ───────────────────────────────────────
  // Coloca o app inteiro em fullscreen do navegador (mesmo comportamento da apresentação).
  // O estado acompanha o evento "fullscreenchange", então ESC/F11 também ficam sincronizados.
  useEffect(() => {
    const onFsChange = () => setTelaCheia(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const alternarTelaCheia = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch((err) => console.log("Erro fullscreen:", err));
    } else {
      document.exitFullscreen?.();
    }
  }, []);

  // ─── Perfil e Permissões do Usuário Logado ─────────────────
  const userRole = useMemo(() => {
    // Ordem de prioridade para capturar o papel real (dev, admin, member):
    // 1. perfil.role do banco public.profiles
    // 2. profile.role
    // 3. app_metadata.role do auth
    // 4. user_metadata.role do auth
    // 5. user.role (apenas se for dev, admin ou member, ignorando 'authenticated' do Supabase)
    const candidates = [
      user?.perfil?.role,
      user?.profile?.role,
      user?.app_metadata?.role,
      user?.user_metadata?.role,
      user?.role !== "authenticated" ? user?.role : null,
    ];

    for (const cand of candidates) {
      if (!cand || typeof cand !== "string") continue;
      const clean = cand.trim().toLowerCase();
      if (clean === "dev" || clean === "admin" || clean === "member") {
        return clean;
      }
    }

    return "member";
  }, [user]);

  const permissoes = usePermissao(userRole);

  // Garantir que perfis sem acesso não acessem abas restritas (avanço ocultado para admin e member)
  useEffect(() => {
    if (userRole === "member" && (vista === "avanco" || vista === "histograma" || vista === "macrofluxo")) {
      setVista("grafico");
    } else if (userRole === "admin" && vista === "avanco") {
      setVista("grafico");
    }
  }, [userRole, vista]);

  const T = THEME[tema];
  const chartRef = useRef(null);
  const axisRef = useRef(null);
  const fileRef = useRef(null);
  const importTipo = useRef("plan"); // plan | avanco | replanejamento
  const drag = useRef(null);
  const saveTimer = useRef(null);
  const projRef = useRef(null);
  projRef.current = proj;
  const salvoRef = useRef(null); // objeto `proj` que já está no banco; diferente de proj = há alteração pendente
  const [falhaSalvar, setFalhaSalvar] = useState(null); // mensagem enquanto a obra aberta não sobe
  const [conflito, setConflito] = useState(null); // obra local recusada porque o banco tem versão mais nova
  const conflitoRef = useRef(null);
  conflitoRef.current = conflito;
  const [rascunhos, setRascunhos] = useState([]);

  const flash = useCallback((m) => {
    setStatus(m);
    setTimeout(() => setStatus(""), 3000);
  }, []);

  /* ─── Persistência (Supabase Backend + Local Fallback + Auto Sync) ───────── */
  const carregarPastas = useCallback(async () => {
    const { pastas: lista, vinculos } = await apiClient.getPastas();
    setPastas(lista);
    setVinculosPasta(vinculos);
  }, []);

  const listar = useCallback(async () => {
    carregarPastas();
    setRascunhos(listarRascunhos());
    try {
      const serverProjetos = await apiClient.getProjetos();
      if (!serverProjetos) {
        // Falha de conexão não é "nenhuma obra": mantém o que já está na tela
        if (!projRef.current) setFalhaSalvar("Não foi possível carregar a lista de obras. Verifique a conexão e recarregue a página.");
        return [];
      }
      if (!projRef.current) setFalhaSalvar(null);
      const serverLista = Array.isArray(serverProjetos)
        ? serverProjetos.map((item) => {
            const p = item.dados || item;
            return {
              id: item.id,
              nome: item.nome || p.nome || "Sem nome",
              incorporador: item.dados?.incorporador || p.incorporador || "",
              em: item.updated_at ? new Date(item.updated_at).getTime() : Date.now(),
              nTorres: p.torres?.length ?? 0,
              nAtividades: p.atividades?.length ?? 0,
              user_id: item.user_id ?? null,
              grupo_id: item.grupo_id ?? null,
              arquivado: !!(p.arquivado || item.arquivado),
              arquivado_em: p.arquivado_em || null,
            };
          })
        : [];

      setSalvos(serverLista);
      return serverLista;
    } catch (err) {
      console.warn("Erro ao listar projetos:", err);
      return [];
    }
  }, [user]);

  /* ─── Biblioteca Global de Macrofluxos (Persistência no Supabase) ────────── */
  const carregarMacrofluxos = useCallback(async () => {
    try {
      const data = await apiClient.getMacrofluxos();
      if (Array.isArray(data)) {
        setMacrofluxos(data);
        return data;
      }
    } catch (err) {
      console.warn("Erro ao buscar macrofluxos da nuvem:", err);
    }
    return [];
  }, []);

  const handleSalvarMacrofluxo = useCallback(async (macro) => {
    if (!macro || !macro.id) return null;
    if (!permissoes.podeEditar) {
      flash("Perfil de Membro possui acesso somente visualizador e não pode alterar macrofluxos.");
      return null;
    }
    try {
      const saved = await apiClient.salvarMacrofluxo(macro, user?.id);
      const resultado = saved || macro;
      setMacrofluxos((prev) => {
        const existe = prev.some((m) => m.id === resultado.id);
        if (existe) {
          return prev.map((m) => (m.id === resultado.id ? resultado : m));
        }
        return [...prev, resultado];
      });
      // Sincronizar também no projeto aberto
      setProj((p) => {
        if (!p) return p;
        const listaAtual = p.macrofluxos || [];
        const jaTem = listaAtual.some((m) => m.id === resultado.id);
        const novaLista = jaTem
          ? listaAtual.map((m) => (m.id === resultado.id ? resultado : m))
          : [...listaAtual, resultado];
        return { ...p, macrofluxos: novaLista };
      });
      flash(`Macrofluxo "${macro.nome}" salvo no banco com sucesso!`);
      return resultado;
    } catch (err) {
      console.error("Erro ao salvar macrofluxo:", err);
      flash("Erro ao salvar macrofluxo no banco de dados.");
      throw err;
    }
  }, [user?.id, flash, permissoes.podeEditar]);

  const handleExcluirMacrofluxo = useCallback(async (id) => {
    if (!id) return;
    if (!permissoes.podeEditar) {
      flash("Perfil de Membro possui acesso somente visualizador e não pode excluir macrofluxos.");
      return;
    }
    try {
      await apiClient.excluirMacrofluxo(id);
      setMacrofluxos((prev) => prev.filter((m) => m.id !== id));
      setProj((p) => {
        if (!p) return p;
        return {
          ...p,
          macrofluxos: (p.macrofluxos || []).filter((m) => m.id !== id),
        };
      });
      flash("Macrofluxo excluído da biblioteca.");
    } catch (err) {
      console.error("Erro ao excluir macrofluxo:", err);
      flash("Erro ao excluir macrofluxo do banco.");
    }
  }, [flash, permissoes.podeEditar]);

  useEffect(() => {
    async function initAuth() {
      try {
        // Retorno do login Microsoft (?login=microsoft | ?login_erro=...)
        const retorno = lerRetornoLoginDaUrl();
        if (retorno?.erro) {
          setErroLogin(retorno.erro);
          setModal("login");
        } else if (retorno?.microsoft) {
          try {
            const { user: logado } = await concluirLoginMicrosoft();
            setUser(logado);
            flash(`Login realizado como ${logado.perfil?.nome || logado.email}`);
            return;
          } catch (e) {
            setErroLogin(e?.message || "Falha no login com a Microsoft.");
            setModal("login");
          }
        }

        const sessao = await obterSessao();
        if (sessao?.user) {
          const enriched = await obterPerfilUsuario(sessao.user);
          setUser(enriched);
          if (sessao.access_token) {
            sessionStorage.setItem("lob:auth_token", sessao.access_token);
            sessionStorage.setItem("lob:user", JSON.stringify(enriched));
          }
        } else {
          const storedUser = sessionStorage.getItem("lob:user");
          const storedToken = sessionStorage.getItem("lob:auth_token");
          if (storedUser && storedToken) {
            try {
              const parsed = JSON.parse(storedUser);
              setUser(parsed);
              obterPerfilUsuario(parsed).then((fresh) => {
                if (fresh) setUser(fresh);
              });
            } catch {}
          }
        }
      } catch (e) {
        console.warn("Erro ao restaurar sessão:", e);
      } finally {
        setAuthLoading(false);
      }
    }
    initAuth();
    carregarMacrofluxos();
  }, [carregarMacrofluxos]);

  const sincronizarPerfil = useCallback(async () => {
    if (!user) return;
    try {
      const freshUser = await obterPerfilUsuario(user);
      if (freshUser) {
        setUser((prev) => {
          if (!prev) return freshUser;
          if (prev.role !== freshUser.role || prev.perfil?.nome !== freshUser.perfil?.nome) {
            return freshUser;
          }
          return prev;
        });
      }
    } catch (e) {
      console.warn("Erro ao sincronizar perfil do Supabase:", e);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    if (user) {
      sincronizarPerfil();
    }
    carregarMacrofluxos();
    const params = new URLSearchParams(window.location.search);
    const obraId = params.get("obra") || params.get("p") || params.get("projeto");
    if (obraId) {
      abrir(obraId);
    } else {
      listar();
    }
  }, [authLoading, user, listar, sincronizarPerfil, carregarMacrofluxos]);

  const handleLogout = async () => {
    await salvarPendente();
    await logout();
    setConflito(null);
    setUser(null);
    setProj(null);
    setTela("home");
    flash("Sessão encerrada com sucesso");
  };

  const salvar = useCallback(
    async (p, silencioso = false, opcoes = {}) => {
      if (!p) return;
      if (!permissoes.podeEditar) {
        if (!silencioso) flash("Acesso somente visualizador: alterações não podem ser salvas.");
        return;
      }
      // Guarda neste navegador ANTES de enviar: só sai daqui quando o banco confirmar
      const guardado = gravarRascunho(p, apiClient.versaoDaObra(p.id));
      if (conflitoRef.current && !opcoes.forcar) return false;
      try {
        const projetoComUser = {
          ...p,
          user_id: p.user_id || user?.id || null,
        };

        const savedProject = await apiClient.salvarProjeto(projetoComUser, user?.id, opcoes);
        if (!savedProject) {
          throw new Error("Não foi possível sincronizar a obra com o servidor");
        }

        confirmarRascunho(p, savedProject.updated_at);
        if (projRef.current === p) {
          salvoRef.current = p;
          setFalhaSalvar(null);
        }
        setSalvos((prev) => [
          {
            ...prev.find((x) => x.id === p.id),
            id: p.id,
            nome: p.nome,
            em: Date.now(),
            nTorres: p.torres?.length ?? 0,
            nAtividades: p.atividades?.length ?? 0,
          },
          ...prev.filter((x) => x.id !== p.id),
        ]);

        if (!silencioso) flash("Empreendimento salvo no Supabase");
        return true;
      } catch (err) {
        console.error("Erro ao salvar obra:", err);
        if (err.code === "CONFLITO") {
          setConflito(p);
          return false;
        }
        // Aviso fixo (não some sozinho): o usuário precisa saber que a obra não subiu
        setFalhaSalvar(
          `Não foi possível salvar na nuvem: ${err.message || "erro desconhecido"}. ` +
            (guardado ? "Suas alterações estão guardadas neste navegador." : "NÃO feche esta aba.")
        );
        return false;
      }
    },
    [flash, user, permissoes.podeEditar]
  );

  /** Envia o que ainda não subiu. Retorna false se a obra aberta continua sem salvar. */
  const salvarPendente = async () => {
    clearTimeout(saveTimer.current);
    if (!permissoes.podeEditar) return true;
    // Repete enquanto houver edição feita durante o próprio envio
    while (projRef.current && projRef.current !== salvoRef.current) {
      if (!(await salvar(projRef.current, true))) return false;
    }
    return true;
  };

  const handleSalvarApontamentoAvanco = useCallback(
    async (atividadeId, novoAvanco, apontamentoData) => {
      if (!proj || !atividadeId) return;
      if (!permissoes.podeEditar) {
        flash("Acesso somente visualizador: você não pode registrar apontamentos.");
        return;
      }

      const ativ = proj.atividades?.find((a) => a.id === atividadeId);
      if (!ativ) return;

      const patch = {
        avanco: novoAvanco,
      };

      if (apontamentoData.pavimentoId) {
        patch.pavimentoAtualId = apontamentoData.pavimentoId;
      }

      if (novoAvanco === 100 && !ativ.realFim) {
        patch.realFim = apontamentoData.data || iso(hoje());
      } else if (novoAvanco > 0 && !ativ.realIni) {
        patch.realIni = apontamentoData.data || iso(hoje());
      } else if (novoAvanco === 0) {
        patch.realIni = null;
        patch.realFim = null;
      }

      const historicoAntigo = Array.isArray(ativ.historicoAvanco) ? ativ.historicoAvanco : [];
      const novoHistorico = [...historicoAntigo, apontamentoData];
      patch.historicoAvanco = novoHistorico;

      const projAtualizado = {
        ...proj,
        atividades: proj.atividades.map((a) => (a.id === atividadeId ? { ...a, ...patch } : a)),
      };

      setProj(projAtualizado);

      try {
        const torre = proj.torres?.find((t) => t.id === ativ.torreId);
        await apiClient.salvarApontamentoAvanco(
          {
            ...apontamentoData,
            projetoId: proj.id,
            projetoNome: proj.nome,
            atividadeId: ativ.id,
            atividadeNome: ativ.nome,
            torreId: ativ.torreId,
            torreNome: torre?.nome || "",
          },
          user
        );

        if (await salvar(projAtualizado, true)) flash(`Avanço de "${ativ.nome}" (${novoAvanco}%) e mão de obra gravados no banco!`);
      } catch (err) {
        console.error("Erro ao sincronizar apontamento:", err);
        flash("Apontamento registrado localmente.");
      }
    },
    [proj, user, salvar, flash, permissoes.podeEditar]
  );

  useEffect(() => {
    // Sem alteração pendente não há o que enviar: abrir uma obra não pode regravá-la
    if (!proj || proj === salvoRef.current || conflito) return;
    const enviar = async () => {
      const ok = await salvar(proj, true);
      // Falhou: tenta de novo sozinho enquanto a obra seguir aberta sem novas edições
      if (ok === false && projRef.current === proj && !conflitoRef.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(enviar, 30000);
      }
    };
    saveTimer.current = setTimeout(enviar, 1200);
    return () => clearTimeout(saveTimer.current);
  }, [proj, salvar, conflito]);

  // Fechar/recarregar a aba (ou o portal remover o iframe, que só dispara pagehide) com
  // alteração pendente: guarda o rascunho e, quando possível, pede confirmação
  useEffect(() => {
    const aoSair = (e) => {
      const p = projRef.current;
      if (!p || p === salvoRef.current || !permissoes.podeEditar) return;
      gravarRascunho(p, apiClient.versaoDaObra(p.id));
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", aoSair);
    window.addEventListener("pagehide", aoSair);
    return () => {
      window.removeEventListener("beforeunload", aoSair);
      window.removeEventListener("pagehide", aoSair);
    };
  }, [permissoes.podeEditar]);

  /** Carrega a obra do banco, ou o rascunho deste navegador se houver alteração que não subiu. */
  const carregarObra = async (id) => {
    let serverProj;
    let aberta;
    do {
      if (!(await salvarPendente())) return false;
      aberta = projRef.current;
      serverProj = await apiClient.getProjeto(id);
    } while (permissoes.podeEditar && projRef.current !== aberta); // editou durante a busca: envia antes de trocar
    const rascunho = permissoes.podeEditar ? assumirRascunho(id) : null;
    const dados = rascunho?.dados || serverProj?.dados;
    if (!dados) {
      flash("Empreendimento não encontrado ou sem conexão");
      return false;
    }
    // Com a base do rascunho, o salvamento detecta se outra pessoa alterou a obra nesse meio tempo
    const base = rascunho ? rascunho.base : serverProj.updated_at;
    if (base) apiClient.definirVersaoDaObra(id, base);
    salvoRef.current = rascunho ? null : dados;
    setFalhaSalvar(null);
    setProj(dados);
    setSelId(null);
    return true;
  };

  const resolverConflito = async (escolha) => {
    const minha = projRef.current?.id === conflito.id ? projRef.current : conflito;
    if (escolha === "substituir") {
      if (await salvar(minha, true, { forcar: true })) setConflito(null);
      return;
    }
    const copia = duplicarObra(minha, `${minha.nome} (minha versão ${fmtBR(hoje())})`);
    if (!(await salvar(copia, true, { forcar: true }))) {
      removerRascunho(copia.id); // a original continua guardada no rascunho dela
      return;
    }
    removerRascunho(minha.id);
    salvoRef.current = minha;
    setConflito(null);
    await carregarObra(minha.id);
    flash(`Sua versão foi salva como "${copia.nome}"`);
  };

  const abrir = async (id) => {
    if (!(await carregarObra(id))) return;
    setModal(null);
    setTela("editor");
    flash("Empreendimento carregado");
  };

  const selecionarObra = async (id) => {
    if (!(await carregarObra(id))) return;
    setFiltroTorre("TODAS");
    setVista("grafico");
    setTela("editor");
  };

  const criarNovaObra = async (novoProjeto) => {
    if (!permissoes.podeCriar) {
      flash("Acesso negado: apenas administradores e desenvolvedores podem criar obras.");
      return;
    }
    const projetoComUser = {
      ...novoProjeto,
      user_id: user?.id || null,
    };
    const ok = await salvar(projetoComUser, true);
    if (!ok) {
      removerRascunho(projetoComUser.id); // o formulário continua aberto para tentar de novo
      setFalhaSalvar("A obra não foi criada. Verifique a conexão (ou entre novamente) e tente de novo.");
      return;
    }
    salvoRef.current = projetoComUser;
    setFalhaSalvar(null);
    setProj(projetoComUser);
    await listar();
    setSelId(null);
    setFiltroTorre("TODAS");
    setVista("grafico");
    setModal(null);
    setTela("editor");
    flash(`Obra "${novoProjeto.nome}" criada e salva!`);
  };

  const excluirObra = async (id) => {
    if (!permissoes.podeExcluir) {
      flash("Acesso negado: apenas desenvolvedores (Dev) podem apagar obras.");
      return;
    }
    try {
      // Só some da tela depois que o banco confirmar a exclusão
      await apiClient.excluirProjeto(id);
      removerRascunhosDaObra(id);
      setRascunhos(listarRascunhos());
      setSalvos((prev) => prev.filter((e) => e.id !== id));

      if (proj?.id === id) {
        setProj(null);
        setTela("home");
      }
      flash("Obra excluída permanentemente com sucesso!");
    } catch (err) {
      console.error("Erro ao excluir obra:", err);
      flash(err.message || "Não foi possível excluir permanentemente a obra.");
    }
  };

  const alternarArquivamentoObra = async (id, arquivar = true) => {
    if (!permissoes.podeExcluir) {
      flash("Acesso restrito: apenas desenvolvedores (Dev) podem arquivar ou desarquivar obras.");
      return;
    }
    try {
      let p = null;
      if (proj?.id === id) {
        p = proj;
      } else {
        const serverP = await apiClient.getProjeto(id);
        p = serverP?.dados || serverP;
        if (serverP?.updated_at) apiClient.definirVersaoDaObra(id, serverP.updated_at);
      }

      if (!p) {
        flash("Obra não encontrada para alterar arquivamento.");
        return;
      }

      const atualizado = {
        ...p,
        arquivado: !!arquivar,
        arquivado_em: arquivar ? new Date().toISOString() : null,
        arquivado_por: arquivar ? (user?.email || user?.nome || "Dev") : null,
      };

      if (proj?.id === id) {
        setProj(atualizado);
      }

      setSalvos((prev) =>
        prev.map((s) => (s.id === id ? { ...s, arquivado: !!arquivar, arquivado_em: atualizado.arquivado_em } : s))
      );

      await apiClient.salvarProjeto(atualizado, user?.id);
      await listar();

      flash(
        arquivar
          ? `Obra "${p.nome || "Obra"}" arquivada com sucesso!`
          : `Obra "${p.nome || "Obra"}" desarquivada com sucesso!`
      );
    } catch (err) {
      console.error("Erro ao alterar arquivamento da obra:", err);
      flash("Erro ao salvar status de arquivamento da obra.");
    }
  };

  /* ─── Pastas da tela inicial (Dev e Admin organizam) ─────────── */
  const criarPasta = async (nome, obraIdsParaMover = [], parentId = null) => {
    if (!permissoes.podeOrganizarPastas) {
      flash("Acesso negado: apenas Admin ou Dev podem organizar pastas.");
      return;
    }
    try {
      const nova = await apiClient.criarPasta(nome, user, parentId);
      if (obraIdsParaMover.length) {
        await apiClient.moverObrasParaPasta(obraIdsParaMover, nova.id);
      }
      await carregarPastas();
      flash(
        obraIdsParaMover.length
          ? `Pasta "${nome}" criada com ${obraIdsParaMover.length} ${obraIdsParaMover.length === 1 ? "obra" : "obras"}.`
          : `Pasta "${nome}" criada.`
      );
    } catch (err) {
      console.error("Erro ao criar pasta:", err);
      throw new Error(
        parentId
          ? "Não foi possível criar a subpasta. Verifique se a migration de subpastas (migration_pastas_subpastas.sql) foi aplicada."
          : "Não foi possível criar a pasta. Verifique se a migration de pastas foi aplicada."
      );
    }
  };

  const renomearPasta = async (id, nome) => {
    try {
      await apiClient.renomearPasta(id, nome);
      await carregarPastas();
      flash(`Pasta renomeada para "${nome}".`);
    } catch (err) {
      console.error("Erro ao renomear pasta:", err);
      throw new Error("Não foi possível renomear a pasta.");
    }
  };

  const pedirExcluirPasta = (pasta) => {
    if (!permissoes.podeOrganizarPastas) {
      flash("Acesso negado: apenas Admin ou Dev podem organizar pastas.");
      return;
    }
    const temSubpastas = pastas.some((p) => p.parent_id === pasta?.id);
    setModalConfirmacao({
      titulo: "Excluir Pasta",
      mensagem: temSubpastas
        ? "A pasta e todas as subpastas dela serão removidas. As obras que estão nelas NÃO serão excluídas: elas voltam para Suas Obras."
        : "A pasta será removida. As obras que estão nela NÃO serão excluídas: elas voltam para Suas Obras.",
      itemNome: pasta?.nome || "Esta Pasta",
      textoBotao: "Sim, Excluir Pasta",
      onConfirmar: async () => {
        setModalConfirmacao(null);
        try {
          await apiClient.excluirPasta(pasta.id);
          await carregarPastas();
          flash(`Pasta "${pasta.nome}" excluída. As obras voltaram para Suas Obras.`);
        } catch (err) {
          console.error("Erro ao excluir pasta:", err);
          flash("Erro ao excluir a pasta.");
        }
      },
    });
  };

  const moverObrasParaPasta = async (obraIds, pastaId) => {
    if (!permissoes.podeOrganizarPastas) {
      flash("Acesso negado: apenas Admin ou Dev podem organizar pastas.");
      return;
    }
    const anterior = vinculosPasta;
    // atualização otimista
    setVinculosPasta((prev) => {
      const next = { ...prev };
      obraIds.forEach((id) => {
        if (pastaId) next[id] = pastaId;
        else delete next[id];
      });
      return next;
    });
    try {
      await apiClient.moverObrasParaPasta(obraIds, pastaId);
      const destino = pastaId ? pastas.find((p) => p.id === pastaId)?.nome : null;
      flash(destino ? `Obra movida para "${destino}".` : "Obra movida para Suas Obras.");
    } catch (err) {
      console.error("Erro ao mover obra:", err);
      setVinculosPasta(anterior);
      flash("Erro ao mover a obra de pasta.");
    }
  };

  const pedirExcluirObra = (id) => {
    if (!permissoes.podeExcluir) {
      flash("Acesso negado: apenas desenvolvedores (Dev) podem apagar obras.");
      return;
    }
    const obra = salvos.find((s) => s.id === id) || (proj?.id === id ? proj : null);
    setModalConfirmacao({
      titulo: "Excluir Obra",
      mensagem: "ATENÇÃO: Você está prestes a excluir permanentemente esta obra e todos os seus dados de linha de balanço, avanços e configurações no banco de dados. Esta ação não pode ser desfeita.",
      itemNome: obra?.nome || "Esta Obra",
      textoBotao: "Sim, Excluir Obra",
      onConfirmar: async () => {
        setModalConfirmacao(null);
        await excluirObra(id);
      },
    });
  };

  const voltarParaHome = async () => {
    // Não sai do editor com trabalho que não subiu (o aviso fixo explica o motivo)
    if (!(await salvarPendente())) return;
    setProj(null);
    setTela("home");
    await listar();
  };

  /* ─── Eixo Y (Pavimentos e Torres) ──────────────────────────── */
  const rows = useMemo(() => {
    if (!proj) return [];
    const out = [];
    proj.torres.forEach((t) => {
      if (filtroTorre !== "TODAS" && filtroTorre !== t.id) return;
      if (collapsed[t.id]) return;
      proj.locais
        .filter((l) => l.torreId === t.id)
        .sort((a, b) => b.ordem - a.ordem)
        .forEach((l) => out.push({ ...l, torre: t }));
    });
    return out;
  }, [proj, filtroTorre, collapsed]);

  const rowIdx = useMemo(() => {
    const m = {};
    rows.forEach((r, i) => (m[r.id] = i));
    return m;
  }, [rows]);

  const grupos = useMemo(() => {
    const g = [];
    rows.forEach((r, i) => {
      const last = g[g.length - 1];
      if (last && last.torreId === r.torreId) last.fim = i;
      else g.push({ torreId: r.torreId, nome: r.torre.nome, ini: i, fim: i });
    });
    return g;
  }, [rows]);

  /* ─── Eixo X (Linha do Tempo) ───────────────────────────────── */
  // Marcos com a data já resolvida (data fixa ou vinculada a uma atividade)
  const marcosResolvidos = useMemo(() => resolverMarcos(proj), [proj]);

  const [t0, t1] = useMemo(() => {
    if (!proj) return [new Date(), new Date()];
    const ds = [];
    proj.atividades.forEach((a) => {
      ds.push(D(a.dataIni), D(a.dataFim));
      if (a.realIni) ds.push(D(a.realIni));
      if (a.realFim) ds.push(D(a.realFim));
    });
    marcosResolvidos.forEach((m) => ds.push(D(m.dataResolvida)));
    let ini;
    let fim;
    if (!ds.length) {
      const z = D(proj.dataZero);
      ini = z;
      fim = addDays(z, 180);
    } else {
      ini = addDays(new Date(Math.min(...ds.map(Number))), -12);
      fim = addDays(new Date(Math.max(...ds.map(Number))), 16);
    }
    // "Ocultar meses passados" (salvo na obra): o eixo começa no mês atual.
    if (proj.ocultarMesesPassados) {
      const h = hoje();
      const inicioMesAtual = new Date(h.getFullYear(), h.getMonth(), 1);
      if (ini < inicioMesAtual) ini = inicioMesAtual;
      if (fim < addDays(ini, 60)) fim = addDays(ini, 60);
    }
    return [ini, fim];
  }, [proj, marcosResolvidos]);

  const meses = useMemo(() => construirMeses(t0, t1, pxPerDay), [t0, t1, pxPerDay]);

  const chartW = useMemo(() => {
    if (!meses.length) return 800;
    const ult = meses[meses.length - 1];
    return Math.max(800, Math.round(ult.x1));
  }, [meses]);

  const chartH = rows.length * rowH;

  const xOf = useCallback(
    (d) => {
      if (!d || !meses.length) return 0;
      return xDeData(meses, pxPerDay, typeof d === "string" ? D(d) : d);
    },
    [meses, pxPerDay]
  );

  const dateOfX = useCallback(
    (xPixels) => {
      if (!meses.length) return hoje();
      return ajustarFimDeSemanaParaSegunda(dataDeX(meses, pxPerDay, xPixels));
    },
    [meses, pxPerDay]
  );

  const diffDaysPlanning = useCallback(
    (dataIni, dataFim) => {
      const x1 = xOf(dataIni);
      const x2 = xOf(dataFim);
      return Math.max(1, Math.round(Math.abs(x2 - x1) / Math.max(0.1, pxPerDay)));
    },
    [xOf, pxPerDay]
  );

  const yMid = useCallback((id) => (rowIdx[id] ?? 0) * rowH + rowH / 2, [rowIdx, rowH]);

  /* ─── Métricas de Produção (Considerando Calendário Nacional e Produtividade) ─── */
  const metrica = useCallback(
    (a) => {
      const i = rowIdx[a.locIniId],
        f = rowIdx[a.locFimId];
      const nLoc = i == null || f == null ? 0 : Math.abs(f - i) + 1;
      const diasTotais = diffDaysPlanning(D(a.dataIni), D(a.dataFim));
      const diasProdutivos = calcularDiasProdutivos(D(a.dataIni), D(a.dataFim));
      // Ritmo considerando DIAS_MES (20 dias úteis de trabalho por mês: 4 semanas de 5 dias)
      const ritmoMes = (nLoc / Math.max(1, diasProdutivos)) * DIAS_MES;
      return {
        nLoc,
        dias: diasTotais,
        diasProdutivos,
        ritmoMes,
        diasPorPav: diasProdutivos / Math.max(1, nLoc),
        meses: diasTotais / DIAS_MES,
      };
    },
    [rowIdx, diffDaysPlanning]
  );

  /* ─── Detecção de Cruzamentos / Conflitos ───────────────────── */
  const alertas = useMemo(() => {
    if (!proj) return [];
    const FMT_BR = (d) =>
      `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
    const linhas = proj.atividades.filter(
      (a) => a.modo === "LINHA" && a.visivel !== false && rowIdx[a.locIniId] != null && rowIdx[a.locFimId] != null
    );
    const out = [];
    for (let i = 0; i < linhas.length; i++) {
      for (let j = i + 1; j < linhas.length; j++) {
        const a = linhas[i],
          b = linhas[j];
        if (a.torreId !== b.torreId) continue;
        const p = segIntersect(
          { x: xOf(D(a.dataIni)), y: rowIdx[a.locIniId] },
          { x: xOf(D(a.dataFim)), y: rowIdx[a.locFimId] },
          { x: xOf(D(b.dataIni)), y: rowIdx[b.locIniId] },
          { x: xOf(D(b.dataFim)), y: rowIdx[b.locFimId] }
        );
        if (p) {
          const r = rows[Math.round(p.y)];
          out.push({
            id: `${a.id}-${b.id}`,
            aId: a.id,
            bId: b.id,
            texto: `${a.nome} cruza ${b.nome}`,
            onde: r ? r.nome : "—",
            quando: FMT_BR(dateOfX(p.x)),
            x: p.x,
            y: p.y * rowH + rowH / 2,
          });
        }
      }
    }
    return out;
  }, [proj?.atividades, rowIdx, rows, xOf, dateOfX, rowH]);

  /* ─── Auditoria de Incoerências de Predecessoras (Macrofluxo) ─── */
  const incoerenciasPredecessoras = useMemo(() => {
    return auditarIncoerenciasPredecessoras(proj);
  }, [proj]);

  /* ─── Ações de Atividades ───────────────────────────────────── */
  const upA = (id, patch) => {
    if (!permissoes.podeEditar) return;
    setProj((p) => {
      let mudou = false;
      const atividades = p.atividades.map((a) => {
        if (a.id !== id) return a;
        const updated = { ...a, ...patch };
        if (patch.dataIni) updated.dataIni = iso(ajustarFimDeSemanaParaSegunda(patch.dataIni));
        if (patch.dataFim) updated.dataFim = iso(ajustarFimDeSemanaParaSegunda(patch.dataFim));
        if (patch.realIni) updated.realIni = iso(ajustarFimDeSemanaParaSegunda(patch.realIni));
        if (patch.realFim) updated.realFim = iso(ajustarFimDeSemanaParaSegunda(patch.realFim));
        // Sem diferença real (ex.: clique sem arrastar): mantém o mesmo objeto,
        // evitando passo vazio no Ctrl+Z e salvamento desnecessário.
        if (Object.keys(updated).every((k) => updated[k] === a[k])) return a;
        mudou = true;
        return updated;
      });
      return mudou ? { ...p, atividades } : p;
    });
  };

  const sel = proj ? (proj.atividades.find((a) => a.id === selId) || null) : null;
  const torreAtiva = () => proj ? (proj.torres.find((x) => x.id === filtroTorre) || proj.torres[0]) : null;

  const novaAtividade = () => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível criar atividades.");
      return;
    }
    const t = torreAtiva();
    const ls = proj.locais.filter((l) => l.torreId === t.id).sort((a, b) => a.ordem - b.ordem);
    if (!ls.length) return flash("Crie pavimentos antes de criar atividades");
    const base = ajustarFimDeSemanaParaSegunda(D(proj.dataZero || new Date()));
    const fim = ajustarFimDeSemanaParaSegunda(addDays(base, 80));
    const a = {
      id: uid(),
      torreId: t.id,
      nome: "Nova atividade",
      cor: gerarCorAleatoria(),
      modo: "LINHA",
      visivel: true,
      locIniId: ls[0].id,
      locFimId: ls[ls.length - 1].id,
      dataIni: iso(base),
      dataFim: iso(fim),
      realIni: null,
      realFim: null,
      avanco: 0,
      pavimentoAtualId: null,
    };
    setProj((p) => ({ ...p, atividades: [...p.atividades, a] }));
    setSelId(a.id);
    setShowProps(true);
    setTab("atividades");
    if (vista !== "grafico") setVista("grafico");
  };

  const duplicar = (a) => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível duplicar atividades.");
      return;
    }
    const n = { ...a, id: uid(), nome: a.nome + " (cópia)" };
    setProj((p) => ({ ...p, atividades: [...p.atividades, n] }));
    setSelId(n.id);
  };

  const excluir = (id) => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível excluir atividades.");
      return;
    }
    setProj((p) => ({
      ...p,
      marcos: sincronizarDatasMarcos(p.marcos, p.atividades),
      atividades: p.atividades.filter((a) => a.id !== id),
    }));
    if (selId === id) setSelId(null);
  };

  const pedirExcluirAtividade = (id) => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível excluir atividades.");
      return;
    }
    const ativ = proj?.atividades?.find((a) => a.id === id);
    if (!ativ) return;
    setModalConfirmacao({
      titulo: "Excluir Atividade",
      mensagem: "Tem certeza que deseja excluir esta atividade da linha de balanço? Essa ação removerá seu planejamento e histórico de avanço associado.",
      itemNome: ativ.nome,
      textoBotao: "Excluir Atividade",
      onConfirmar: () => {
        setProj((p) => ({
          ...p,
          marcos: sincronizarDatasMarcos(p.marcos, p.atividades),
          atividades: p.atividades.filter((a) => a.id !== id),
        }));
        if (selId === id) setSelId(null);
        setModalConfirmacao(null);
        flash(`Atividade "${ativ.nome}" excluída.`);
      },
    });
  };

  // ─── Tecla Delete: excluir a linha/bloco selecionado ──────────
  // Usa a mesma confirmação do botão "Excluir" do painel de propriedades.
  const deleteKeyRef = useRef(null);
  deleteKeyRef.current = () => {
    if (tela !== "editor" || !proj || vista !== "grafico" || !selId) return;
    if (modal || modalConfirmacao || modalApontar) return;
    if (!proj.atividades?.some((a) => a.id === selId)) return;
    pedirExcluirAtividade(selId);
  };
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Delete" || e.repeat) return;
      const el = e.target;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return;
      e.preventDefault();
      deleteKeyRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  /* ─── Desfazer / Refazer (Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z) ──────
   * Observa cada mudança de `proj` e guarda a versão anterior.
   * O histórico vale só para a sessão e zera ao trocar/reabrir a obra. */
  const histRef = useRef(criarHistorico());
  const projAnteriorRef = useRef(null);
  const aplicandoHistRef = useRef(false);
  const [histInfo, setHistInfo] = useState({ desfazer: 0, refazer: 0 });
  const sincronizarHistInfo = useCallback(() => {
    const h = histRef.current;
    setHistInfo((prev) =>
      prev.desfazer === h.passado.length && prev.refazer === h.futuro.length
        ? prev
        : { desfazer: h.passado.length, refazer: h.futuro.length }
    );
  }, []);

  useEffect(() => {
    const anterior = projAnteriorRef.current;
    projAnteriorRef.current = proj;
    if (aplicandoHistRef.current) {
      aplicandoHistRef.current = false;
      return;
    }
    if (!proj || !anterior || anterior.id !== proj.id) {
      histRef.current = criarHistorico();
      sincronizarHistInfo();
      return;
    }
    if (anterior === proj) return;
    // Um arraste inteiro (do clique ao soltar) vira um único passo.
    histRef.current = registrarMudanca(histRef.current, anterior, { grupo: drag.current || null });
    sincronizarHistInfo();
  }, [proj, sincronizarHistInfo]);

  // Ao sair/entrar no editor (inclusive reabrir a mesma obra), começa do zero.
  useEffect(() => {
    histRef.current = criarHistorico();
    sincronizarHistInfo();
  }, [tela, sincronizarHistInfo]);

  const aplicarHistorico = useCallback(
    (acao) => {
      if (!permissoes.podeEditar || !proj || drag.current) return;
      const fn = acao === "refazer" ? refazer : desfazer;
      const r = fn(histRef.current, proj);
      if (!r) {
        flash(acao === "refazer" ? "Nada para refazer" : "Nada para desfazer");
        return;
      }
      histRef.current = r.hist;
      aplicandoHistRef.current = r.projeto !== proj;
      setProj(r.projeto);
      if (selId && !r.projeto.atividades?.some((a) => a.id === selId)) setSelId(null);
      sincronizarHistInfo();
      flash(acao === "refazer" ? "Alteração refeita" : "Alteração desfeita");
    },
    [permissoes.podeEditar, proj, selId, flash, sincronizarHistInfo]
  );

  /* ─── Ocultar meses passados (preferência salva na obra) ─────── */
  const alternarMesesPassados = useCallback(() => {
    if (!permissoes.podeEditar) return;
    setProj((p) => (p ? { ...p, ocultarMesesPassados: !p.ocultarMesesPassados } : p));
  }, [permissoes.podeEditar]);

  const histKeyRef = useRef(null);
  histKeyRef.current = (e) => {
    if (tela !== "editor" || !proj) return;
    const acao = atalhoHistorico(e);
    if (!acao) return;
    const el = e.target;
    const tag = el?.tagName;
    // Em campos de texto, mantém o desfazer nativo do navegador.
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return;
    e.preventDefault();
    aplicarHistorico(acao);
  };
  useEffect(() => {
    const onKey = (e) => histKeyRef.current?.(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* ─── Importação de Planilha Excel / CSV ─────────────────────── */
  const abrirImport = (tipo) => {
    if (!permissoes.podeImportar) {
      flash("Perfil de Membro possui acesso somente visualizador e não pode importar dados.");
      return;
    }
    importTipo.current = tipo;
    if (tipo === "replanejamento") {
      setModal("replanejamento");
    } else {
      setModal("importar");
    }
  };

  const importarArquivo = async (file) => {
    if (!file) return;
    if (!permissoes.podeImportar) {
      flash("Perfil de Membro possui acesso somente visualizador e não pode importar dados.");
      return;
    }
    const t = torreAtiva();
    const tipo = importTipo.current;
    try {
      const { registros } = await processarArquivoImportacao({
        file,
        tipo,
        proj,
        torreAtivaId: t?.id,
      });

      const resultado = aplicarImportacaoAoProjeto({
        proj,
        registros,
        tipo,
        torreAtivaId: t?.id,
      });

      setProj(resultado.novoProj);
      if (resultado.atualizadas > 0 || resultado.criadas > 0) {
        salvar(resultado.novoProj, true);
      }
      setModal(null);
      flash(resultado.resumo);
    } catch (err) {
      setModal(null);
      flash(err.message || "Não foi possível ler o arquivo");
    }
  };

  const baixarModeloExcel = (tipoModelo) => {
    if (tipoModelo === "avanco") {
      exportarModeloAvanco({ proj, torreId: filtroTorre, flash });
    } else if (tipoModelo === "replanejamento") {
      exportarModeloReplanejamento({ proj, torreId: filtroTorre, flash });
    } else {
      exportarModeloAtividades({ proj, torreId: filtroTorre, flash });
    }
  };

  const [dragInfo, setDragInfo] = useState(null);

  /* ─── Ajustes Diretos de Velocidade e Inclinação ────────────── */
  const ajustarVelocidade = useCallback(
    (id, novaVelocidade) => {
      if (!permissoes.podeEditar) return;
      const a = proj ? proj.atividades.find((x) => x.id === id) : null;
      if (!a) return;
      const m = metrica(a);
      const nLoc = Math.max(1, m.nLoc);
      // Mesma base (dias produtivos) usada em metrica().ritmoMes — antes somava dias corridos,
      // o que fazia o ritmo exibido sair ~40% acima do pedido e os botões "pularem".
      const novaDataFim = iso(calcularDataFimPorRitmo(D(a.dataIni), D(a.dataFim), nLoc, novaVelocidade, DIAS_MES));
      if (novaDataFim !== a.dataFim) upA(id, { dataFim: novaDataFim });
    },
    [proj?.atividades, metrica, upA, permissoes.podeEditar]
  );

  const ajustarDias = useCallback(
    (id, novosDias) => {
      if (!permissoes.podeEditar) return;
      const a = proj ? proj.atividades.find((x) => x.id === id) : null;
      if (!a) return;
      const d = Math.max(1, Number(novosDias) || 1);
      const novaDataFim = iso(ajustarFimDeSemanaParaSegunda(addDays(D(a.dataIni), d)));
      upA(id, { dataFim: novaDataFim });
    },
    [proj?.atividades, upA, permissoes.podeEditar]
  );

  /* ─── Arraste Interativo no Gráfico ─────────────────────────── */
  const onDown = (e, a, modo) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setSelId(a.id);
    if (!permissoes.podeEditar) {
      // Perfil de membro: apenas seleciona a atividade para inspeção
      return;
    }
    if (modo === "rotulo") {
      // Arraste do texto ao longo da linha: guarda o vetor da linha (em px) e a posição inicial.
      const lx = xOf(D(a.dataFim)) - xOf(D(a.dataIni));
      const ly = yMid(a.locFimId) - yMid(a.locIniId);
      drag.current = { id: a.id, modo, x0: e.clientX, y0: e.clientY, lx, ly, r0: posicaoRotulo(a) };
      return;
    }
    const m = metrica(a);
    drag.current = {
      id: a.id,
      modo,
      x0: e.clientX,
      y0: e.clientY,
      di: a.dataIni,
      df: a.dataFim,
      li: a.locIniId,
      lf: a.locFimId,
      nome: a.nome,
    };
    setDragInfo({
      active: true,
      id: a.id,
      modo,
      x: e.clientX,
      y: e.clientY,
      nome: a.nome,
      di: a.dataIni,
      df: a.dataFim,
      ritmoMes: m.ritmoMes,
      dias: m.dias,
      nLoc: m.nLoc,
    });
  };

  const onMove = (e) => {
    const g = drag.current;
    if (!g) return;
    if (g.modo === "rotulo") {
      const r = moverRotuloAoLongoDaLinha(g.r0, e.clientX - g.x0, e.clientY - g.y0, g.lx, g.ly);
      upA(g.id, { rotuloPos: r });
      return;
    }
    const snap = snapWeek ? 7 : 1;
    const dd = Math.round((e.clientX - g.x0) / pxPerDay / snap) * snap;
    const dr = Math.round((e.clientY - g.y0) / rowH);

    let nextDi = g.di;
    let nextDf = g.df;
    let nextLi = g.li;
    let nextLf = g.lf;

    const alvo = (locId) => {
      const i = rowIdx[locId];
      if (i == null) return locId;
      const tw = rows[i].torreId;
      const k = Math.max(0, Math.min(rows.length - 1, i + dr));
      return rows[k].torreId === tw ? rows[k].id : locId;
    };

    if (g.modo === "move") {
      const curX0 = xOf(D(g.di));
      const curX1 = xOf(D(g.df));
      nextDi = iso(dateOfX(curX0 + dd * pxPerDay));
      nextDf = iso(dateOfX(curX1 + dd * pxPerDay));
      upA(g.id, {
        dataIni: nextDi,
        dataFim: nextDf,
      });
    } else if (g.modo === "ini") {
      const curX0 = xOf(D(g.di));
      const nd = dateOfX(curX0 + dd * pxPerDay);
      if (diffDaysPlanning(nd, D(g.df)) >= 1) {
        nextDi = iso(nd);
        nextLi = alvo(g.li);
        upA(g.id, { dataIni: nextDi, locIniId: nextLi });
      }
    } else if (g.modo === "fim" || g.modo === "tilt" || g.modo === "speed") {
      const curX1 = xOf(D(g.df));
      const nd = dateOfX(curX1 + dd * pxPerDay);
      if (diffDaysPlanning(D(g.di), nd) >= 1) {
        nextDf = iso(nd);
        if (g.modo === "fim") nextLf = alvo(g.lf);
        upA(g.id, { dataFim: nextDf, ...(g.modo === "fim" ? { locFimId: nextLf } : {}) });
      }
    }

    const dur = Math.max(1, calcularDiasProdutivos(D(nextDi), D(nextDf)));
    const iIdx = rowIdx[nextLi] ?? 0;
    const fIdx = rowIdx[nextLf] ?? 0;
    const nLoc = Math.abs(fIdx - iIdx) + 1;
    const ritmoMes = (nLoc / dur) * DIAS_MES;

    setDragInfo({
      active: true,
      id: g.id,
      modo: g.modo,
      x: e.clientX,
      y: e.clientY,
      nome: g.nome,
      di: nextDi,
      df: nextDf,
      ritmoMes,
      dias: Math.max(1, diffDaysPlanning(D(nextDi), D(nextDf))), // dias corridos (exibição)
      nLoc,
    });
  };

  const onUp = (e) => {
    if (drag.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {}
    }
    drag.current = null;
    setDragInfo(null);
  };

  /* ─── Arraste da Barra Lateral para o Gráfico ─────────────── */
  const handleDropActivityFromSidebar = (actId, offsetX, offsetY) => {
    if (!permissoes.podeEditar) return;
    if (!proj || !proj.atividades) return;
    const a = proj.atividades.find((x) => x.id === actId);
    if (!a) return;
    const dIni = a.dataIni ? D(a.dataIni) : new Date();
    const dFim = a.dataFim ? D(a.dataFim) : addDays(dIni, 30);
    const duracaoDias = Math.max(1, diffDaysPlanning(dIni, dFim));
    const targetDate = dateOfX(offsetX);
    const targetDataFim = dateOfX(offsetX + duracaoDias * pxPerDay);

    const floorIdx = Math.max(0, Math.min(rows.length - 1, Math.floor(offsetY / rowH)));
    const droppedRow = rows[floorIdx];

    let patch = {
      dataIni: iso(targetDate),
      dataFim: iso(targetDataFim),
      visivel: true,
    };

    if (droppedRow && droppedRow.torreId === a.torreId) {
      const i = rowIdx[a.locIniId];
      const f = rowIdx[a.locFimId];
      if (i != null && f != null) {
        const span = f - i;
        const newIni = floorIdx;
        const newFim = Math.max(0, Math.min(rows.length - 1, newIni + span));
        if (rows[newIni]?.torreId === a.torreId && rows[newFim]?.torreId === a.torreId) {
          patch.locIniId = rows[newIni].id;
          patch.locFimId = rows[newFim].id;
        }
      }
    }

    upA(actId, patch);
    setSelId(actId);
    setShowProps(true);
    flash(`Atividade "${a.nome}" agendada para ${fmtBR(targetDate)}`);
  };

  /* ─── Exportação (Exclusivamente Excel e PNG) ───────────────── */
  const doExport = (formato, nomeBase) => {
    // Gantt / Escadinha / Prédinho: exporta o que está na tela nos mesmos formatos do TxC
    if (estiloGrafico !== "txc") {
      const dataMs = new Date(dataFoto + "T00:00:00").getTime();
      const sufixo = `${nomeBase || proj.nome || "tempo-x-caminho"} - ${NOMES_ESTILO[estiloGrafico]}`;
      if (formato === "xlsx") {
        const linhas = tabelaDaVisualizacao(estiloGrafico, ativVisiveis, rows, rowIdx, dataMs);
        exportarExcel({ proj, rows, rowIdx, metrica, pavimentoHoje, nomeBase: sufixo, flash, abaExtra: { nome: NOMES_ESTILO[estiloGrafico], linhas } });
      } else if (formato === "png") {
        const { svg, width, height } = svgDaVisualizacao({
          estilo: estiloGrafico, atividades: ativVisiveis, rows, rowIdx, rowH, xOf, chartW, meses, dataMs,
          titulo: proj.nome || "Tempo × Caminho",
        });
        exportarPNG({ svgString: svg, width, height, surfaceColor: "#FFFFFF", nomeBase: sufixo, flash });
      }
      return;
    }

    if (formato === "xlsx") {
      exportarExcel({ proj, rows, rowIdx, metrica, pavimentoHoje, nomeBase, flash });
      return;
    }

    if (formato === "png") {
      if (!chartRef.current) {
        flash("Abra a aba Gráfico para gerar a imagem em PNG");
        return;
      }
      const PAD = 24;
      const TOP = 52;
      const exportW = LABEL_W + chartW + PAD * 2;
      const exportH = TOP + HEADER_H + chartH + PAD * 2;

      const svgString = buildSVG({
        proj,
        rows,
        grupos,
        chartW,
        chartH,
        axisSvgContent: axisRef.current?.innerHTML,
        chartSvgContent: chartRef.current?.innerHTML,
        T,
        rowH,
      });
      exportarPNG({ svgString, width: exportW, height: exportH, surfaceColor: T.surface, nomeBase, flash });
    }
  };

  /* ─── Linhas personalizadas (faixas extras no eixo vertical) ─── */
  const adicionarLinhaPersonalizada = (torreId, { nome, refLocalId, posicao }) => {
    if (!permissoes.podeEditar) return;
    setProj((p) => ({
      ...p,
      locais: inserirLinhaPersonalizada(p.locais, { id: uid(), torreId, nome, refLocalId, posicao }),
    }));
    setModal(null);
    flash(`Linha "${nome}" criada`);
  };

  const renomearLinhaPersonalizada = (localId, nome) => {
    if (!permissoes.podeEditar) return;
    setProj((p) => ({ ...p, locais: p.locais.map((l) => (l.id === localId ? { ...l, nome } : l)) }));
  };

  const removerLinha = (localId) => {
    if (!permissoes.podeEditar || !proj) return;
    const r = removerLinhaPersonalizada(proj.locais, proj.atividades, localId);
    if (!r.ok) {
      flash(r.motivo);
      return;
    }
    setProj((p) => ({ ...p, locais: p.locais.filter((l) => l.id !== localId) }));
    flash("Linha removida (Ctrl+Z para desfazer)");
  };

  /* ─── Estrutura e Pavimentos ────────────────────────────────── */
  const gerarPavimentos = (torreId, { fundacao = true, subsolos = 0, tipo = 25, cobertura = true, tampa = true }) => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível alterar pavimentos.");
      return;
    }
    const ls = [];
    let o = 0;
    if (fundacao) ls.push({ id: uid(), torreId, nome: "Fundação", tipo: "FUNDACAO", ordem: o++ });
    for (let i = subsolos; i >= 1; i--) ls.push({ id: uid(), torreId, nome: `${i}º Subsolo`, tipo: "SUBSOLO", ordem: o++ });
    ls.push({ id: uid(), torreId, nome: "Térreo", tipo: "TERREO", ordem: o++ });
    for (let i = 1; i <= tipo; i++) ls.push({ id: uid(), torreId, nome: `${i}º Pavimento`, tipo: "TIPO", ordem: o++ });
    if (cobertura) ls.push({ id: uid(), torreId, nome: "Cobertura", tipo: "COBERTURA", ordem: o++ });
    if (tampa) ls.push({ id: uid(), torreId, nome: "Tampa cobertura", tipo: "TECNICO", ordem: o++ });

    setProj((p) => ({
      ...p,
      locais: [...p.locais.filter((l) => l.torreId !== torreId), ...ls],
      atividades: p.atividades.filter((a) => a.torreId !== torreId),
    }));
    setModal(null);
    flash(`${ls.length} pavimentos gerados`);
  };

  const replicarTorre = (origemId, offset) => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível replicar torres.");
      return;
    }
    const orig = proj.torres.find((t) => t.id === origemId);
    const novaId = uid();
    const mapa = {};
    const nLocais = proj.locais
      .filter((l) => l.torreId === origemId)
      .map((l) => {
        const id = uid();
        mapa[l.id] = id;
        return { ...l, id, torreId: novaId };
      });
    const nAtivs = proj.atividades
      .filter((a) => a.torreId === origemId)
      .map((a) => ({
        ...a,
        id: uid(),
        torreId: novaId,
        locIniId: mapa[a.locIniId],
        locFimId: mapa[a.locFimId],
        dataIni: iso(addDays(D(a.dataIni), offset)),
        dataFim: iso(addDays(D(a.dataFim), offset)),
        realIni: null,
        realFim: null,
        avanco: 0,
        pavimentoAtualId: null,
      }));
    const nome = `Torre ${proj.torres.length + 1}`;
    setProj((p) => ({
      ...p,
      torres: [...p.torres, { id: novaId, nome, offsetDias: offset, origem: origemId }],
      locais: [...p.locais, ...nLocais],
      atividades: [...p.atividades, ...nAtivs],
    }));
    setModal(null);
    flash(`${nome} replicada de ${orig.nome} · defasagem ${offset} dias`);
  };

  const aplicarMacrofluxo = ({ macrofluxoId, torreId, dataInicio, substituirExistentes }) => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível aplicar macrofluxos.");
      return;
    }
    try {
      const res = gerarAtividadesDoMacrofluxo({
        proj,
        macrofluxoId,
        torreId,
        dataInicio,
        substituirExistentes,
        listaMacrofluxos: macrofluxos,
      });
      setProj(res.novoProj);
      if (torreId !== "TODAS") {
        setFiltroTorre(torreId);
      }
      setVista("grafico");
      flash(`Macrofluxo "${res.nomeMacro}" aplicado com sucesso! (${res.totalNovas} atividades geradas)`);
    } catch (err) {
      flash(err.message || "Erro ao aplicar macrofluxo");
    }
  };

  const excluirTorre = (id) => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível excluir torres.");
      return;
    }
    if (proj.torres.length <= 1) return flash("O empreendimento precisa de ao menos uma torre");
    setProj((p) => ({
      ...p,
      torres: p.torres.filter((t) => t.id !== id),
      locais: p.locais.filter((l) => l.torreId !== id),
      atividades: p.atividades.filter((a) => a.torreId !== id),
    }));
    if (filtroTorre === id) setFiltroTorre("TODAS");
  };

  const pedirExcluirTorre = (id) => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível excluir torres.");
      return;
    }
    if (proj.torres.length <= 1) return flash("O empreendimento precisa de ao menos uma torre");
    const t = proj.torres.find((x) => x.id === id);
    setModalConfirmacao({
      titulo: "Excluir Torre",
      mensagem: "Tem certeza que deseja excluir esta torre? Todas as atividades e pavimentos associados a ela também serão removidos.",
      itemNome: t?.nome || "Torre",
      textoBotao: "Excluir Torre",
      onConfirmar: () => {
        setProj((p) => ({
          ...p,
          torres: p.torres.filter((x) => x.id !== id),
          locais: p.locais.filter((l) => l.torreId !== id),
          atividades: p.atividades.filter((a) => a.torreId !== id),
        }));
        if (filtroTorre === id) setFiltroTorre("TODAS");
        setModalConfirmacao(null);
        flash(`Torre "${t?.nome || ""}" excluída.`);
      },
    });
  };

  const addTorreVazia = () => {
    if (!permissoes.podeEditar) {
      flash("Acesso somente visualizador: não é possível adicionar torres.");
      return;
    }
    setProj((p) => ({
      ...p,
      torres: [...p.torres, { id: uid(), nome: `Torre ${p.torres.length + 1}`, offsetDias: 0, origem: null }],
    }));
  };

  const ativVisiveis = proj ? proj.atividades.filter(
    (a) => a.visivel !== false && rowIdx[a.locIniId] != null && rowIdx[a.locFimId] != null
  ) : [];

  const pavimentoHoje = useCallback(
    (a) => {
      if (!a) return null;
      const calc = calcularStatusAtividade(a, proj, rowIdx, hoje());
      if (!calc) return null;
      const estado =
        calc.status === "ATRASADA"
          ? "em atraso"
          : calc.status === "CONCLUIDA"
          ? "concluída"
          : calc.status === "EM_ANDAMENTO"
          ? "em execução"
          : "não iniciada";
      const loc = calc.pavAtualNome || calc.pavCorteNome || null;
      return {
        estado,
        loc,
        ...calc,
      };
    },
    [proj, rowIdx]
  );

  /* ─── Renderização ──────────────────────────────────────────── */
  if (authLoading) {
    return (
      <div
        className="w-full h-screen flex flex-col items-center justify-center gap-3 select-none"
        style={{ background: T.bg, color: T.text, fontFamily: FONT }}
      >
        <Loader2 size={32} className="animate-spin" style={{ color: "#FE5000" }} />
        <span style={{ fontSize: 13, color: T.muted }}>Carregando autenticação...</span>
      </div>
    );
  }

  if (tela === "home" || !proj) {
    return (
      <>
        <HomeScreen
          salvos={salvos}
          projAtualId={proj?.id}
          tema={tema}
          user={user}
          userRole={userRole}
          onLogout={handleLogout}
          onAbrirLogin={() => setModal("login")}
          onSelecionarObra={selecionarObra}
          onNovaObra={() => setModal("novaObra")}
          onExcluirObra={pedirExcluirObra}
          onArquivarObra={alternarArquivamentoObra}
          pastas={pastas}
          vinculosPasta={vinculosPasta}
          onCriarPasta={criarPasta}
          onRenomearPasta={renomearPasta}
          onExcluirPasta={pedirExcluirPasta}
          onMoverObras={moverObrasParaPasta}
          onRecuperarObras={permissoes.podeExcluir ? () => setModal("recuperarObras") : null}
          telaCheia={telaCheia}
          onAlternarTelaCheia={alternarTelaCheia}
        />
        <AvisoNaoSalvo
          mensagem={falhaSalvar}
          rascunhos={permissoes.podeEditar ? rascunhos : []}
          onAbrir={selecionarObra}
          onEntrar={user ? null : () => setModal("login")}
        />
        <NovidadesTour user={user} userRole={userRole} tema={tema} />
        {modal === "login" && (
          <AuthScreen
            tema={tema}
            erroInicial={erroLogin}
            onClose={() => { setModal(null); setErroLogin(""); }}
            onLoginSuccess={(loggedUser) => {
              setUser(loggedUser);
              setErroLogin("");
              setModal(null);
              listar();
              flash(`Login realizado como ${loggedUser.perfil?.nome || loggedUser.email}`);
            }}
          />
        )}
        {modal === "recuperarObras" && permissoes.podeExcluir && (
          <ModalRecuperarObras
            T={T}
            onClose={() => setModal(null)}
            onRecuperada={async (msg) => {
              await listar();
              flash(msg);
            }}
          />
        )}
        {modal === "novaObra" && (
          <ModalNovaObra
            T={T}
            tema={tema}
            onClose={() => setModal(null)}
            onCriar={criarNovaObra}
          />
        )}
        {modalConfirmacao && (
          <ModalConfirmarExclusao
            T={T}
            titulo={modalConfirmacao.titulo}
            mensagem={modalConfirmacao.mensagem}
            itemNome={modalConfirmacao.itemNome}
            textoBotao={modalConfirmacao.textoBotao}
            onConfirmar={modalConfirmacao.onConfirmar}
            onCancelar={() => setModalConfirmacao(null)}
          />
        )}
      </>
    );
  }

  return (
    <div className="w-full h-screen flex flex-row overflow-hidden" style={{ background: T.bg, fontFamily: FONT, color: T.text }}>
      <input
        ref={fileRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          importarArquivo(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* ── Barra de Navegação Lateral (Sleek SidebarNav) ── */}
      <SidebarNav
        proj={proj}
        setProj={setProj}
        vista={vista}
        setVista={setVista}
        filtroTorre={filtroTorre}
        setFiltroTorre={setFiltroTorre}
        tema={tema}
        setTema={setTema}
        onAbrirModal={setModal}
        onSalvar={salvar}
        onVoltarHome={voltarParaHome}
        onLogout={handleLogout}
        user={user}
        userRole={userRole}
        permissoes={permissoes}
        telaCheia={telaCheia}
        onAlternarTelaCheia={alternarTelaCheia}
      />

      {/* ── Área de Conteúdo Central da Aplicação ── */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden relative">
        {vista === "avanco" && permissoes.podeVerAbaAvanco ? (
          <AvancoView
            T={T}
            proj={proj}
            setProj={setProj}
            rows={rows}
            rowIdx={rowIdx}
            onVoltarGrafico={() => setVista("grafico")}
            onSelectAtividade={(id) => {
              setSelId(id);
              setVista("grafico");
              setShowProps(true);
            }}
            onAbrirImport={abrirImport}
            onAbrirModalApontar={(ativ) => setModalApontar(ativ)}
            onIrParaHistograma={() => setVista("histograma")}
            flash={flash}
            user={user}
            podeEditar={permissoes.podeEditar}
            podeImportar={permissoes.podeImportar}
          />
        ) : vista === "histograma" && userRole !== "member" ? (
          <HistogramaView
            T={T}
            proj={proj}
            setProj={setProj}
            filtroTorre={filtroTorre}
            onAbrirModalApontar={(ativ) => setModalApontar(ativ || proj?.atividades?.[0] || null)}
            onSelectAtividade={(id) => {
              setSelId(id);
              setVista("grafico");
              setShowProps(true);
            }}
            flash={flash}
            user={user}
            userRole={userRole}
            permissoes={permissoes}
            podeEditar={permissoes.podeEditar}
            onVoltarAoGrafico={() => setVista("grafico")}
          />
        ) : vista === "resumo" ? (
          <Resumo
            T={T}
            proj={proj}
            metrica={metrica}
            pavimentoHoje={pavimentoHoje}
            rowIdx={rowIdx}
            onVoltar={() => setVista("grafico")}
            onSelect={(id) => {
              setSelId(id);
              setVista("grafico");
              setShowProps(true);
            }}
          />
        ) : vista === "metas" ? (
          <MetasView
            T={T}
            proj={proj}
            rows={rows}
            rowIdx={rowIdx}
            onVoltar={() => setVista("grafico")}
            onSelectAtividade={(id) => {
              setSelId(id);
              setVista("grafico");
              setShowProps(true);
            }}
          />
        ) : vista === "macrofluxo" && userRole !== "member" ? (
          <MacrofluxoView
            T={T}
            proj={proj}
            setProj={setProj}
            macrofluxos={macrofluxos}
            onSalvarMacrofluxo={handleSalvarMacrofluxo}
            onExcluirMacrofluxo={handleExcluirMacrofluxo}
            onVoltar={() => setVista("grafico")}
            onAplicarTorre={(macroId) =>
              setModal({
                tipo: "aplicarMacrofluxo",
                macroId,
                torreId: filtroTorre !== "TODAS" ? filtroTorre : proj.torres[0]?.id,
              })
            }
            podeEditar={permissoes.podeEditar}
          />
        ) : (
          <div className="flex-1 flex min-h-0 relative">
            {/* Painel Esquerdo de Atividades e Estrutura */}
            <Sidebar
              T={T}
              tab={tab}
              setTab={setTab}
              proj={proj}
              setProj={setProj}
              filtroTorre={filtroTorre}
              selId={selId}
              setSelId={setSelId}
              setShowProps={setShowProps}
              metrica={metrica}
              alertas={alertas}
              collapsed={collapsed}
              setCollapsed={setCollapsed}
              showActivities={showActivities}
              setShowActivities={setShowActivities}
              upA={upA}
              onNovaAtividade={novaAtividade}
              onAbrirModal={setModal}
              onExcluirTorre={pedirExcluirTorre}
              onAddTorreVazia={addTorreVazia}
              onRenomearLinha={renomearLinhaPersonalizada}
              onRemoverLinha={removerLinha}
              podeEditar={permissoes.podeEditar}
              podeImportar={permissoes.podeImportar}
            />

            {/* Gráfico Central de Linha de Balanço */}
            <div className="flex-1 flex flex-col min-w-0">
              <div className="flex items-center gap-1 px-3 shrink-0 text-[11px]" style={{ height: 40, background: T.panel, borderBottom: `1px solid ${T.line}` }}>
                <span style={{ color: T.dim, fontWeight: 700 }}>ESTILO:</span>
                {[["txc", "TxC"], ["gantt", "Gantt"], ["escadinha", "Escadinha"], ["predinho", "Prédinho"]].map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setEstiloGrafico(k)} className="px-2.5 py-0.5 rounded-md font-semibold cursor-pointer"
                    style={{ background: estiloGrafico === k ? "#FE5000" : T.raised, color: estiloGrafico === k ? "#fff" : T.text, border: `1px solid ${T.line}` }}>
                    {l}
                  </button>
                ))}
              </div>
              <FlowlineChart
                corpoAlternativo={estiloGrafico === "txc" ? null : (op) => (
                  <VisualizacoesAlternativas T={T} estilo={estiloGrafico} rows={rows} rowIdx={rowIdx} rowH={rowH}
                    xOf={xOf} chartW={chartW} meses={meses} atividades={ativVisiveis} dataFoto={dataFoto} setDataFoto={setDataFoto}
                    alertas={alertas} {...op}
                    selId={selId} onSelecionar={(id) => { setSelId(id); if (id) setShowProps(true); }} />
                )}
                T={T}
                proj={proj}
                rows={rows}
                rowIdx={rowIdx}
                grupos={grupos}
                meses={meses}
                chartW={chartW}
                chartH={chartH}
                rowH={rowH}
                setRowH={setRowH}
                pxPerDay={pxPerDay}
                setPxPerDay={setPxPerDay}
                xOf={xOf}
                yMid={yMid}
                ativVisiveis={ativVisiveis}
                alertas={alertas}
                incoerencias={incoerenciasPredecessoras}
                exibirRealizado={exibirRealizado}
                setExibirRealizado={setExibirRealizado}
                exibirCruzamentos={exibirCruzamentos}
                setExibirCruzamentos={setExibirCruzamentos}
                showActivities={showActivities}
                setShowActivities={setShowActivities}
                onSalvar={salvar}
                onAbrirModal={setModal}
                selId={selId}
                setSelId={(id) => {
                  setSelId(id);
                  if (id) setShowProps(true);
                }}
                dragInfo={dragInfo}
                axisRef={axisRef}
                chartRef={chartRef}
                onDown={onDown}
                onMove={onMove}
                onUp={onUp}
                onDropActivity={handleDropActivityFromSidebar}
                podeEditar={permissoes.podeEditar}
                podeImportar={permissoes.podeImportar}
                user={user}
                telaCheia={telaCheia}
                onAlternarTelaCheia={alternarTelaCheia}
                onDesfazer={() => aplicarHistorico("desfazer")}
                onRefazer={() => aplicarHistorico("refazer")}
                qtdDesfazer={histInfo.desfazer}
                qtdRefazer={histInfo.refazer}
                marcos={marcosResolvidos}
                ocultarMesesPassados={!!proj.ocultarMesesPassados}
                onAlternarMesesPassados={alternarMesesPassados}
              />

              {/* Barra de Status e Alertas */}
              <StatusBar
                T={T}
                alertas={alertas}
                status={status}
                exibirCruzamentos={exibirCruzamentos}
                setExibirCruzamentos={setExibirCruzamentos}
                onSelectConflito={(aId) => {
                  setSelId(aId);
                  setShowProps(true);
                }}
              />
            </div>

            {/* Painel Direito de Propriedades e Avanço da Atividade */}
            <PropertiesPanel
              T={T}
              showProps={showProps}
              setShowProps={setShowProps}
              sel={sel}
              proj={proj}
              upA={upA}
              metrica={metrica}
              alertas={alertas}
              ajustarVelocidade={ajustarVelocidade}
              ajustarDias={ajustarDias}
              onDuplicar={duplicar}
              onExcluir={pedirExcluirAtividade}
              onAbrirModalApontar={(ativ) => setModalApontar(ativ)}
              user={user}
              userRole={userRole}
              permissoes={permissoes}
              podeEditar={permissoes.podeEditar}
            />
          </div>
        )}
      </div>

      {/* ── Modais ── */}
      {modal === "importmenu" && permissoes.podeImportar && (
        <ModalImportMenu
          T={T}
          torreNome={torreAtiva()?.nome}
          onClose={() => setModal(null)}
          onSelectTipo={abrirImport}
          onBaixarModelo={baixarModeloExcel}
        />
      )}

      {modal === "importar" && permissoes.podeImportar && (
        <ModalImportar
          T={T}
          tipo={importTipo.current}
          onClose={() => setModal(null)}
          onPickFile={() => fileRef.current?.click()}
          onBaixarModelo={baixarModeloExcel}
        />
      )}

      {modal === "exportar" && (
        <ModalExport
          T={T}
          nomePadrao={proj.nome}
          onClose={() => setModal(null)}
          onOk={doExport}
        />
      )}

      {modal === "abrir" && (
        <ModalAbrir
          T={T}
          projId={proj.id}
          salvos={salvos}
          onClose={() => setModal(null)}
          onAbrir={abrir}
        />
      )}

      {modal === "replicar" && permissoes.podeEditar && (
        <ModalReplicar
          T={T}
          proj={proj}
          onClose={() => setModal(null)}
          onOk={replicarTorre}
        />
      )}

      {modal === "replanejamento" && permissoes.podeImportar && (
        <ModalReplanejamento
          T={T}
          torreNome={torreAtiva()?.nome}
          onClose={() => setModal(null)}
          onExportarModelo={() =>
            exportarModeloReplanejamento({
              proj,
              torreId: filtroTorre,
              flash,
            })
          }
          onImportarArquivo={importarArquivo}
        />
      )}

      {modal?.tipo === "linhaPersonalizada" && permissoes.podeEditar && (
        <ModalLinhaPersonalizada
          T={T}
          proj={proj}
          torreId={modal.torreId}
          onClose={() => setModal(null)}
          onOk={(cfg) => adicionarLinhaPersonalizada(modal.torreId, cfg)}
        />
      )}

      {modal?.tipo === "gerar" && permissoes.podeEditar && (
        <ModalGerar
          T={T}
          onClose={() => setModal(null)}
          onOk={(cfg) => gerarPavimentos(modal.torreId, cfg)}
        />
      )}

      {modal?.tipo === "aplicarMacrofluxo" && permissoes.podeEditar && (
        <ModalAplicarMacrofluxo
          T={T}
          proj={proj}
          setProj={setProj}
          macrofluxos={macrofluxos}
          onSalvarMacrofluxo={handleSalvarMacrofluxo}
          torreId={modal.torreId}
          macroIdInicial={modal.macroId}
          onClose={() => setModal(null)}
          onAplicar={(cfg) => {
            aplicarMacrofluxo(cfg);
            setModal(null);
          }}
        />
      )}

      {modalConfirmacao && (
        <ModalConfirmarExclusao
          T={T}
          titulo={modalConfirmacao.titulo}
          mensagem={modalConfirmacao.mensagem}
          itemNome={modalConfirmacao.itemNome}
          textoBotao={modalConfirmacao.textoBotao}
          onConfirmar={modalConfirmacao.onConfirmar}
          onCancelar={() => setModalConfirmacao(null)}
        />
      )}

      {modalApontar && (
        <ModalApontarAvanco
          T={T}
          isOpen={!!modalApontar}
          onClose={() => setModalApontar(null)}
          atividade={modalApontar}
          proj={proj}
          onSalvar={handleSalvarApontamentoAvanco}
          user={user}
        />
      )}

      {modal === "login" && (
        <AuthScreen
          tema={tema}
          erroInicial={erroLogin}
          onClose={() => { setModal(null); setErroLogin(""); }}
          onLoginSuccess={(loggedUser) => {
            setUser(loggedUser);
            setErroLogin("");
            setModal(null);
            listar();
            flash(`Login realizado como ${loggedUser.perfil?.nome || loggedUser.email}`);
          }}
        />
      )}
      {!conflito && (
        <AvisoNaoSalvo
          mensagem={falhaSalvar}
          onTentar={() => salvar(proj)}
          onEntrar={() => setModal("login")}
        />
      )}
      {conflito && <ModalConflito T={T} nome={conflito.nome} erro={falhaSalvar} onEscolher={resolverConflito} />}
      <NovidadesTour user={user} userRole={userRole} tema={tema} />
    </div>
  );
}
