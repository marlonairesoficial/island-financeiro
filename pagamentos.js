// Telas de pagamento (Absolutos, Alimentação, Estrutura, Arbitragem, Professores, Equipes,
// Reembolsos e Funcionários). Uma função só monta todas, como a Lista do programa Windows.
"use strict";

const pixCampos = () => [
  { k: "tipo_pix", rotulo: "Tipo da chave Pix", tipo: "combo", opcoes: ["", ...TIPOS_PIX] },
  { k: "chave_pix", rotulo: "Chave Pix", tipo: "texto", dica: "vazio = usa a última chave cadastrada" },
];
const situacaoCampos = (rotulo = "Data do pagamento", dica = "se já pagou (vazio = hoje)") => [
  { k: "status", rotulo: "Situação", tipo: "combo", opcoes: [PENDENTE, PAGO], obrigatorio: true, padrao: PENDENTE },
  { k: "data_pagamento", rotulo, tipo: "data", dica },
  { k: "forma", rotulo: "Forma de pagamento", tipo: "combo", opcoes: FORMAS, padrao: "Pix" },
];
const eventoCampo = () => ({ k: "evento_id", rotulo: "Evento", tipo: "evento", obrigatorio: true, padrao: eventoAtual()?.id ?? "" });
const obsCampo = { k: "observacao", rotulo: "Observação", tipo: "texto" };
const comOutros = (base, usados) => { const l = [...base]; l.splice(l.length - 1, 0, ...usados.filter(u => !l.includes(u))); return l; };

// chave da página -> configuração do setor
const SETORES_TELAS = {
  absolutos: {
    origem: "absoluto", item: "pagamento de prêmio", novo: "Novo pagamento de prêmio (absoluto)",
    colunas: [["atleta", "Atleta"], ["catTxt", "Categoria / faixa", 1], ["recebedor", "Recebedor", 1], ["chave_pix", "Chave Pix", 1], ["valorTxt", "Valor a pagar", 0, "num"]],
    campos: () => [eventoCampo(),
      { k: "atleta", rotulo: "Atleta campeão", tipo: "texto", obrigatorio: true },
      { k: "academia", rotulo: "Academia / equipe", tipo: "texto" },
      { k: "faixa", rotulo: "Faixa", tipo: "combo", opcoes: ["", ...FAIXAS] },
      { k: "divisao", rotulo: "Categoria", tipo: "texto", dica: "ex.: Adulto Masculino Pesado" },
      { k: "recebedor", rotulo: "Nome do recebedor", tipo: "livre", opcoes: Banco.nomes("absolutos", "recebedor"), dica: "vazio = o próprio atleta" },
      ...pixCampos(),
      { k: "valor", rotulo: "Valor a ser pago", tipo: "dinheiro", obrigatorio: true },
      ...situacaoCampos()],
    linha: r => ({ catTxt: [r.divisao, r.faixa].filter(Boolean).join(" · ") }),
    validar: d => { d.recebedor = d.recebedor || d.atleta; return Banco.chavePixDe("absolutos", "recebedor", d.recebedor, d); },
    pix: r => [r.recebedor || r.atleta, r.chave_pix],
  },
  alimentacao: {
    origem: "almoco", item: "lançamento de alimentação", novo: "Nova alimentação",
    colunas: [["dataTxt", "Data", 0, "nowrap"], ["fornecedor", "Fornecedor", 1], ["refTxt", "Refeições"], ["unitTxt", "Valor unit.", 1, "num"], ["valorTxt", "Valor total", 0, "num"]],
    campos: () => [eventoCampo(),
      { k: "data", rotulo: "Data", tipo: "data", obrigatorio: true, hoje: true },
      { k: "fornecedor", rotulo: "Fornecedor / restaurante", tipo: "livre", opcoes: Banco.nomes("almocos", "fornecedor") },
      { k: "qtd_staff", rotulo: "Refeições – staff/organização", tipo: "inteiro" },
      { k: "qtd_arbitros", rotulo: "Refeições – árbitros", tipo: "inteiro" },
      { k: "qtd_mesarios", rotulo: "Refeições – mesários", tipo: "inteiro" },
      { k: "qtd_outros", rotulo: "Refeições – outros", tipo: "inteiro", dica: "voluntários, médicos etc." },
      { k: "valor_unitario", rotulo: "Valor por refeição", tipo: "dinheiro", obrigatorio: true },
      ...situacaoCampos(), obsCampo],
    linha: r => ({ refTxt: String(refeicoes(r)), unitTxt: brl(r.valor_unitario) }),
    validar: d => (refeicoes(d) ? null : "Informe quantas refeições (staff, árbitros, mesários ou outros)."),
  },
  estrutura: {
    origem: "estrutura", item: "item de estrutura", novo: "Novo item de estrutura",
    colunas: [["dataTxt", "Data", 0, "nowrap"], ["item", "Item"], ["descricao", "Descrição", 1], ["fornecedor", "Fornecedor", 1], ["qtdTxt", "Qtd", 1], ["valorTxt", "Valor total", 0, "num"]],
    campos: () => [eventoCampo(),
      { k: "data", rotulo: "Data", tipo: "data", obrigatorio: true, hoje: true },
      { k: "item", rotulo: "Item", tipo: "livre", obrigatorio: true, opcoes: comOutros(ITENS_ESTRUTURA, Banco.nomes("estrutura", "item")), dica: "escolha ou digite" },
      { k: "descricao", rotulo: "Descrição", tipo: "texto", dica: "ex.: 4 torres de LED, 20 mesas" },
      { k: "fornecedor", rotulo: "Fornecedor", tipo: "livre", opcoes: Banco.nomes("estrutura", "fornecedor") },
      { k: "quantidade", rotulo: "Quantidade", tipo: "inteiro", padrao: 1 },
      { k: "valor_unitario", rotulo: "Valor unitário", tipo: "dinheiro", obrigatorio: true, dica: "ou o valor total, se quantidade = 1" },
      ...situacaoCampos(), obsCampo],
    linha: r => ({ qtdTxt: String(r.quantidade ?? 1) }),
    validar: d => { d.quantidade = d.quantidade || 1; return null; },
  },
  arbitragem: {
    origem: "arbitragem", item: "pagamento de arbitragem", novo: "Novo pagamento de arbitragem",
    colunas: [["dataTxt", "Data", 0, "nowrap"], ["nome", "Nome"], ["cargo", "Cargo", 1], ["diarias", "Diárias", 1], ["chave_pix", "Chave Pix", 1], ["valorTxt", "Total", 0, "num"]],
    campos: () => [eventoCampo(),
      { k: "data", rotulo: "Data", tipo: "data", obrigatorio: true, hoje: true },
      { k: "nome", rotulo: "Nome", tipo: "livre", obrigatorio: true, opcoes: Banco.nomes("arbitragem", "nome"), dica: "escolha ou digite" },
      { k: "cargo", rotulo: "Cargo", tipo: "combo", obrigatorio: true, opcoes: CARGOS_ARBITRAGEM, padrao: "Árbitro" },
      { k: "diarias", rotulo: "Quantidade de diárias", tipo: "inteiro", padrao: 1 },
      { k: "valor_diaria", rotulo: "Valor da diária", tipo: "dinheiro", obrigatorio: true },
      ...pixCampos(), ...situacaoCampos(), obsCampo],
    validar: d => { d.diarias = d.diarias || 1; return Banco.chavePixDe("arbitragem", "nome", d.nome, d); },
    pix: r => [r.nome, r.chave_pix],
  },
  professores: {
    origem: "professor", item: "custo de professor", novo: "Novo custo de professor",
    colunas: [["dataTxt", "Data", 0, "nowrap"], ["professor", "Professor"], ["academia", "Academia", 1], ["descricao", "Descrição", 1], ["chave_pix", "Chave Pix", 1], ["valorTxt", "Valor", 0, "num"]],
    campos: () => [eventoCampo(),
      { k: "data", rotulo: "Data", tipo: "data", obrigatorio: true, hoje: true },
      { k: "professor", rotulo: "Professor", tipo: "livre", obrigatorio: true, opcoes: Banco.nomes("professores", "professor"), dica: "escolha ou digite" },
      { k: "academia", rotulo: "Academia / equipe", tipo: "livre", opcoes: Banco.nomes("professores", "academia") },
      { k: "tipo_custo", rotulo: "Tipo de custo", tipo: "combo", obrigatorio: true, opcoes: comOutros([...TIPOS_CUSTO_PROFESSOR, ""], Banco.nomes("professores", "tipo_custo")).filter(Boolean), padrao: TIPOS_CUSTO_PROFESSOR[0] },
      { k: "descricao", rotulo: "Descrição", tipo: "texto", dica: "ex.: 12 alunos da turma infantil" },
      ...pixCampos(), { k: "valor", rotulo: "Valor", tipo: "dinheiro", obrigatorio: true }, ...situacaoCampos(), obsCampo],
    validar: d => Banco.chavePixDe("professores", "professor", d.professor, d),
    pix: r => [r.professor, r.chave_pix],
  },
  equipes: {
    origem: "equipe", item: "pagamento de equipe", novo: "Novo pagamento por equipe",
    colunas: [["dataTxt", "Data", 0, "nowrap"], ["equipe", "Equipe"], ["motivo", "Motivo", 1], ["responsavel", "Recebedor", 1], ["chave_pix", "Chave Pix", 1], ["valorTxt", "Valor", 0, "num"]],
    campos: () => [eventoCampo(),
      { k: "data", rotulo: "Data", tipo: "data", obrigatorio: true, hoje: true },
      { k: "equipe", rotulo: "Equipe / academia", tipo: "livre", obrigatorio: true, opcoes: Banco.nomes("pagamentos_equipes", "equipe"), dica: "escolha ou digite" },
      { k: "motivo", rotulo: "Motivo", tipo: "livre", obrigatorio: true, opcoes: comOutros(MOTIVOS_EQUIPE, Banco.nomes("pagamentos_equipes", "motivo")), padrao: MOTIVOS_EQUIPE[0], dica: "escolha ou digite" },
      { k: "responsavel", rotulo: "Nome do recebedor", tipo: "livre", opcoes: Banco.nomes("pagamentos_equipes", "responsavel"), dica: "quem recebe pela equipe" },
      ...pixCampos(), { k: "valor", rotulo: "Valor", tipo: "dinheiro", obrigatorio: true }, ...situacaoCampos(), obsCampo],
    validar: d => Banco.chavePixDe("pagamentos_equipes", "equipe", d.equipe, d),
    pix: r => [r.responsavel || r.equipe, r.chave_pix],
  },
  reembolso: {
    origem: "reembolso", item: "reembolso", novo: "Novo reembolso de cliente", verbo: "reembolsado",
    rotulos: ["Já reembolsado", "Falta reembolsar"], pagos: "Reembolsados",
    colunas: [["dataTxt", "Data", 0, "nowrap"], ["cliente", "Cliente"], ["motivo", "Motivo", 1], ["recebidoTxt", "Recebido", 1, "num"], ["chave_pix", "Chave Pix", 1], ["valorTxt", "Reembolso", 0, "num"]],
    campos: () => [eventoCampo(),
      { k: "data", rotulo: "Data do pedido", tipo: "data", obrigatorio: true, hoje: true },
      { k: "cliente", rotulo: "Cliente / atleta", tipo: "livre", obrigatorio: true, opcoes: Banco.nomes("reembolsos", "cliente"), dica: "escolha ou digite" },
      { k: "motivo", rotulo: "Motivo", tipo: "livre", obrigatorio: true, opcoes: comOutros(MOTIVOS_REEMBOLSO, Banco.nomes("reembolsos", "motivo")), padrao: MOTIVOS_REEMBOLSO[0], dica: "escolha ou digite" },
      { k: "valor_pago", rotulo: "Valor que o cliente pagou", tipo: "dinheiro", dica: "opcional, só para conferência" },
      { k: "valor", rotulo: "Valor a reembolsar", tipo: "dinheiro", obrigatorio: true },
      ...pixCampos().map(c => c.k === "chave_pix" ? { ...c, rotulo: "Chave Pix do cliente" } : c),
      ...situacaoCampos("Data do reembolso", "se já reembolsou (vazio = hoje)"), obsCampo],
    linha: r => ({ recebidoTxt: r.valor_pago ? brl(r.valor_pago) : "" }),
    validar: d => Banco.chavePixDe("reembolsos", "cliente", d.cliente, d),
    pix: r => [r.cliente, r.chave_pix],
  },
  funcionarios: {
    origem: "funcionario", item: "pagamento", novo: "Novo pagamento de funcionário", semEvento: true,
    colunas: [["nome", "Funcionário"], ["funcao", "Função", 1], ["referencia", "Referência"], ["evento", "Evento", 1], ["valorTxt", "Valor", 0, "num"]],
    campos: valores => [
      { k: "funcionario_id", rotulo: "Funcionário", tipo: "combo", obrigatorio: true,
        opcoes: [["", "Escolha…"], ...Banco.listar("funcionarios").filter(f => f.ativo || f.id === valores.funcionario_id)
          .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")).map(f => [f.id, f.nome])] },
      { k: "funcao", rotulo: "Função que exerceu", tipo: "livre", obrigatorio: true, opcoes: comOutros([...FUNCOES, ""], Banco.nomes("pagamentos_func", "funcao")).filter(Boolean), dica: "escolha ou digite" },
      { k: "referencia", rotulo: "Referência", tipo: "texto", obrigatorio: true, padrao: `${String(new Date().getMonth() + 1).padStart(2, "0")}/${new Date().getFullYear()}`, dica: "ex.: 11/2026 ou Diária" },
      { k: "evento_id", rotulo: "Evento (se for diária)", tipo: "evento", padrao: eventoAtual()?.id ?? "" },
      { k: "valor", rotulo: "Valor", tipo: "dinheiro", obrigatorio: true },
      ...situacaoCampos(), obsCampo],
    linha: r => ({ nome: (Banco.achar("funcionarios", r.funcionario_id) || {}).nome || "?" }),
    validar: d => { d.funcionario_id = Number(d.funcionario_id); return null; },
  },
};

// filtro de situação (pílulas) por tela
const situacaoFiltro = {};

function paginaPagamento(chave) {
  const cfg = SETORES_TELAS[chave], origem = cfg.origem, tabela = TABELA_DO_SETOR[origem];
  const verbo = cfg.verbo || "pago";
  const [rotPago, rotFalta] = cfg.rotulos || ["Já pago", "Falta pagar"];
  const nomeEv = Object.fromEntries(Banco.listar("eventos").map(e => [e.id, e.nome]));

  const salvar = id => async dados => {
    const erro = cfg.validar ? cfg.validar(dados) : null;
    if (erro) return erro;
    if (dados.status === PAGO) dados.data_pagamento = dados.data_pagamento || hojeIso();   // ajustar_status
    else dados.data_pagamento = null;
    const eraPago = id && Banco.achar(tabela, id).status === PAGO;
    if (dados.evento_id) localStorage.setItem("evento", dados.evento_id);
    await Banco.salvarPagamento(origem, dados, id);
    aviso(dados.status === PAGO && !eraPago ? `Pago. A saída de ${brl(valorDoItem(origem, dados))} foi lançada em Saídas.` : (id ? "Alterações salvas." : "Lançado como pendente."));
  };

  const marcarPago = async id => {
    const r = Banco.achar(tabela, id);
    abrirFormulario({
      titulo: "Confirmar pagamento",
      campos: [{ k: "data_pagamento", rotulo: "Data do pagamento", tipo: "data", obrigatorio: true, hoje: true },
        { k: "forma", rotulo: "Forma de pagamento", tipo: "combo", opcoes: FORMAS, padrao: r.forma || "Pix" }],
      salvar: async d => {
        await Banco.salvarPagamento(origem, { status: PAGO, data_pagamento: d.data_pagamento, forma: d.forma }, id);
        aviso(`Marcado como ${verbo}. A saída de ${brl(valorDoItem(origem, r))} foi lançada em Saídas.`);
      },
    });
  };
  const marcarPendente = async id => {
    const r = Banco.achar(tabela, id);
    if (!await confirmar("Marcar como pendente", `Voltar para "Pendente"? O valor de ${brl(valorDoItem(origem, r))} será retirado de Saídas.`, "Marcar como pendente", "bt acao-pendente")) return;
    await Banco.salvarPagamento(origem, { status: PENDENTE, data_pagamento: null }, id);
    aviso("Pronto: agora está como \"Pendente\". O valor saiu de Saídas."); mostrar();
  };
  const copiarPix = async r => {
    const [quem, chavePix] = cfg.pix(r);
    if (!chavePix) { aviso(`${quem} não tem chave Pix cadastrada.`); return; }
    if (await copiarTexto(chavePix)) aviso(`Chave Pix de ${quem} copiada. Agora é só colar no app do banco.`);
    else aviso(`Chave Pix de ${quem}: ${chavePix}`);
  };

  const editar = id => {
    const r = Banco.achar(tabela, id);
    const acoes = [];
    if (r.status === PAGO) acoes.push({ texto: "Marcar como pendente", classe: "pendente", fazer: () => { $("dlg-form").close(); marcarPendente(id); } });
    else acoes.push({ texto: `Marcar como ${verbo}`, classe: "pago", fazer: () => { $("dlg-form").close(); marcarPago(id); } });
    if (cfg.pix && cfg.pix(r)[1]) acoes.push({ texto: "Copiar Pix", classe: "pix", fazer: () => copiarPix(r) });
    if (origem === "absoluto") acoes.push({ texto: "Imprimir cupom", classe: "cupom", fazer: () => { $("dlg-form").close(); imprimirCupom(id); } });
    abrirFormulario({
      titulo: `Editar ${cfg.item}`, campos: cfg.campos(r), valores: r, salvar: salvar(id), acoes,
      excluir: async () => {
        const aviso2 = r.status === PAGO ? ` A saída de ${brl(valorDoItem(origem, r))} também sai de Saídas.` : "";
        if (!await confirmar(`Excluir ${cfg.item}`, `Excluir este ${cfg.item}?${aviso2} Essa ação não pode ser desfeita.`)) return false;
        await Banco.excluirPagamento(origem, id); aviso("Excluído."); return true;
      },
    });
  };

  const colunas = [
    ...(cfg.semEvento ? [] : []),
    ...cfg.colunas.map(([k, titulo, estreita, classe]) => ({ k, titulo, estreita: !!estreita, classe })),
    { k: "status", titulo: "Situação", html: l => `<span class="pilula ${l.status === PAGO ? "ok" : "pend"}">${l.status === PAGO ? "✔ " + (cfg.pagos ? "Reembolsado" : "Pago") : "● Pendente"}</span>` },
    { k: "pagoTxt", titulo: "Pago em", estreita: true, classe: "nowrap" },
  ];
  const sit = situacaoFiltro[chave] || "";
  paginaLista(chave, {
    arquivo: chave,
    colunas,
    colunasCsv: [{ k: "eventoNome", titulo: "Evento" }, ...colunas.filter(c => c.k !== "valorTxt").map(c => ({ k: c.k, titulo: c.titulo })),
      { titulo: "Valor", csv: l => l.valorNum.toFixed(2).replace(".", ",") }],
    filtros: [
      { k: "evento", rotulo: "Evento", opcoes: () => [["", "Todos"], ...eventosOrdenados().map(e => [e.id, rotuloEvento(e)])] },
    ],
    linhas: f => Banco.listar(tabela)
      .filter(r => !f.evento || r.evento_id === Number(f.evento))
      .filter(r => !situacaoFiltro[chave] || r.status === situacaoFiltro[chave])
      .sort((a, b) => (a.status === PAGO) - (b.status === PAGO) || (b.data || "").localeCompare(a.data || "") || b.id - a.id)
      .map(r => ({ ...r, ...(cfg.linha ? cfg.linha(r) : {}), dataTxt: fmtData(r.data), evento: nomeEv[r.evento_id] || "",
        eventoNome: nomeEv[r.evento_id] || "", valorNum: valorDoItem(origem, r), valorTxt: brl(valorDoItem(origem, r)),
        pagoTxt: fmtData(r.data_pagamento) })),
    resumo: ls => plural(ls.length, "registro", "registros"),
    novo: () => abrirFormulario({ titulo: cfg.novo, campos: cfg.campos({}), salvar: salvar(null) }),
    editar,
    vazio: { texto: `Nenhum ${cfg.item} lançado ainda.`, botao: `Lançar o primeiro ${cfg.item}` },
    antes: () => {
      // números do topo (já pago / falta pagar) e pílulas de situação
      const f = estadoLista[chave]?.filtros || {};
      const doFiltro = Banco.listar(tabela).filter(r => !f.evento || r.evento_id === Number(f.evento));
      const pago = doFiltro.filter(r => r.status === PAGO).reduce((s, r) => s + valorDoItem(origem, r), 0);
      const falta = doFiltro.filter(r => r.status !== PAGO).reduce((s, r) => s + valorDoItem(origem, r), 0);
      const nPend = doFiltro.filter(r => r.status !== PAGO).length;
      return `<section class="numeros curtos">
          <div><span>${rotPago}</span><strong class="verde-txt">${brl(pago)}</strong></div>
          <div><span>${rotFalta}</span><strong class="${falta ? "alerta-txt" : ""}">${brl(falta)}</strong><small>${plural(nPend, "pendente", "pendentes")}</small></div>
        </section>
        <div class="pilulas" role="group" aria-label="Situação">${[["", "Todos"], [PENDENTE, "Pendentes"], [PAGO, cfg.pagos || "Pagos"]].map(([v, t]) =>
          `<button class="${sit === v ? "ativa" : ""}" data-sit="${v}" aria-pressed="${sit === v}">${t}</button>`).join("")}</div>`;
    },
    depois: p => p.querySelectorAll("[data-sit]").forEach(b => b.onclick = () => { situacaoFiltro[chave] = b.dataset.sit; mostrar(); }),
  });
}

// ---------------------------------------------------------------- Funcionários: cadastro + pagamentos
const abaFuncionarios = { atual: "pagamentos" };
function paginaFuncionarios() {
  if (abaFuncionarios.atual === "pagamentos") paginaPagamento("funcionarios");
  else paginaCadastroFuncionarios();
  $("pagina").insertAdjacentHTML("afterbegin", `<div class="pilulas abas-func" role="tablist">
    <button role="tab" class="${abaFuncionarios.atual === "pagamentos" ? "ativa" : ""}" data-aba="pagamentos">Pagamentos</button>
    <button role="tab" class="${abaFuncionarios.atual === "cadastro" ? "ativa" : ""}" data-aba="cadastro">Cadastro de pessoas</button></div>`);
  $("pagina").querySelectorAll("[data-aba]").forEach(b => b.onclick = () => { abaFuncionarios.atual = b.dataset.aba; mostrar(); });
}

function paginaCadastroFuncionarios() {
  const campos = [
    { k: "nome", rotulo: "Nome completo", tipo: "texto", obrigatorio: true },
    { k: "vinculo", rotulo: "Vínculo", tipo: "combo", opcoes: ["", ...VINCULOS], dica: "vazio = diarista / por evento" },
    { k: "valor_base", rotulo: "Salário ou diária", tipo: "dinheiro" },
    { k: "telefone", rotulo: "Telefone", tipo: "texto" },
    { k: "pix", rotulo: "Chave Pix", tipo: "texto" },
    { k: "ativo", rotulo: "Ativo", tipo: "simnao", padrao: 1 },
  ];
  const salvar = id => async d => {
    d.ativo = Number(d.ativo ?? 1);
    await Banco.salvar("funcionarios", d, id);
    aviso(id ? "Alterações salvas." : "Pessoa cadastrada.");
  };
  paginaLista("func-cadastro", {
    arquivo: "funcionarios",
    colunas: [{ k: "nome", titulo: "Nome" }, { k: "vinculo", titulo: "Vínculo", estreita: true },
      { k: "baseTxt", titulo: "Salário / diária", classe: "num" }, { k: "telefone", titulo: "Telefone", estreita: true },
      { k: "pix", titulo: "Chave Pix", estreita: true },
      { k: "situ", titulo: "Situação", html: l => `<span class="pilula ${l.ativo ? "ok" : "inativo"}">${l.ativo ? "Ativo" : "Inativo"}</span>` }],
    colunasCsv: [{ k: "nome", titulo: "Nome" }, { k: "vinculo", titulo: "Vínculo" }, { k: "baseTxt", titulo: "Salário / diária" },
      { k: "telefone", titulo: "Telefone" }, { k: "pix", titulo: "Chave Pix" }],
    filtros: [],
    linhas: () => [...Banco.listar("funcionarios")].sort((a, b) => b.ativo - a.ativo || a.nome.localeCompare(b.nome, "pt-BR"))
      .map(f => ({ ...f, baseTxt: f.valor_base ? brl(f.valor_base) : "", situ: f.ativo ? "Ativo" : "Inativo" })),
    resumo: ls => `${plural(ls.length, "pessoa", "pessoas")} · ${ls.filter(l => l.ativo).length} ativas`,
    novo: () => abrirFormulario({ titulo: "Nova pessoa", campos, salvar: salvar(null) }),
    editar: id => {
      const r = Banco.achar("funcionarios", id);
      abrirFormulario({
        titulo: "Editar pessoa", campos, valores: r, salvar: salvar(id),
        excluir: async () => {
          const n = Banco.listar("pagamentos_func").filter(p => p.funcionario_id === id).length;
          if (n) { $("form-erro").textContent = `${r.nome} tem ${plural(n, "pagamento", "pagamentos")}. Em vez de excluir, marque "Ativo: Não".`; return false; }
          if (!await confirmar("Excluir pessoa", `Excluir ${r.nome} do cadastro? Essa ação não pode ser desfeita.`)) return false;
          await Banco.excluir("funcionarios", id); aviso("Pessoa excluída."); return true;
        },
      });
    },
    vazio: { texto: "Nenhuma pessoa cadastrada. Cadastre quem trabalha nos eventos.", botao: "Cadastrar a primeira pessoa" },
  });
}

// Copia texto. Sem https (iPad pela rede de casa) o navigator.clipboard não existe: usa o jeito antigo.
async function copiarTexto(texto) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(texto); return true; } } catch {}
  const t = document.createElement("textarea");
  t.value = texto; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px";
  (document.querySelector("dialog[open]") || document.body).appendChild(t);
  t.focus(); t.setSelectionRange(0, texto.length);
  let ok = false; try { ok = document.execCommand("copy"); } catch {}
  t.remove(); return ok;
}
