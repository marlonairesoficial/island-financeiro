// Banco do app web: as mesmas tabelas e colunas do programa Windows (financeiro.db), guardadas
// no IndexedDB do navegador. O banco inteiro fica na memória e é gravado depois de cada mudança.
"use strict";

const FORMAS = ["Pix", "Dinheiro", "Transferência", "Cartão de débito", "Cartão de crédito", "Boleto", "Outro"];
const CATEGORIAS = {
  entrada: ["Saldo inicial", "Inscrições", "Filiações/Anuidades", "Graduações/Exames", "Patrocínio",
    "Doações", "Outros"],
  saida: ["Premiação de absolutos", "Alimentação", "Estrutura do evento", "Custos de professores",
    "Pagamento por equipes", "Reembolso de clientes", "Pessoal/Funcionários", "Arbitragem", "Medalhas",
    "Troféus", "Aluguel de espaço", "Transporte/Hospedagem", "Material/Equipamentos", "Taxas bancárias",
    "Outros"],
};
// mesma tabela de setores do programa (SETORES_PAGAMENTO): origem, nome curto, chave do Painel
const SETORES = [
  ["absoluto", "Absolutos", "abs"], ["almoco", "Alimentação", "almoco"],
  ["arbitragem", "Arbitragem", "arb"], ["equipe", "Equipes", "equipe"],
  ["estrutura", "Estrutura", "estrutura"], ["funcionario", "Funcionários", "func"],
  ["professor", "Professores", "prof"], ["reembolso", "Reembolsos", "reemb"],
];
const ORIGENS_CURTAS = Object.fromEntries(SETORES.map(s => [s[0], s[1]]));
// tabela do banco e categoria da saída automática de cada setor (iguais às do programa)
const TABELA_DO_SETOR = { absoluto: "absolutos", almoco: "almocos", arbitragem: "arbitragem",
  equipe: "pagamentos_equipes", estrutura: "estrutura", funcionario: "pagamentos_func",
  professor: "professores", reembolso: "reembolsos" };
const CATEGORIA_DO_SETOR = { absoluto: "Premiação de absolutos", almoco: "Alimentação",
  arbitragem: "Arbitragem", equipe: "Pagamento por equipes", estrutura: "Estrutura do evento",
  funcionario: "Pessoal/Funcionários", professor: "Custos de professores", reembolso: "Reembolso de clientes" };
const TABELAS = ["eventos", "lancamentos", "orcamentos", "funcionarios", ...Object.values(TABELA_DO_SETOR)];
const PAGO = "Pago", PENDENTE = "Pendente";
const FAIXAS = ["Branca", "Cinza e branca", "Cinza", "Cinza e preta", "Amarela e branca", "Amarela",
  "Amarela e preta", "Laranja e branca", "Laranja", "Laranja e preta", "Verde e branca", "Verde",
  "Verde e preta", "Azul", "Roxa", "Marrom", "Preta"];
const FUNCOES = ["Chamador", "Mesário", "Portaria", "Segurança", "Atendimento ao Cliente", "Premiadora",
  "Auxiliar de premiação", "Coordenador", "Montador do evento"];
const CARGOS_ARBITRAGEM = ["Coordenador de Arbitragem", "Árbitro"];
const VINCULOS = ["Fixo mensal", "Diarista / por evento", "Prestador de serviço"];
const TIPOS_PIX = ["CPF", "CNPJ", "Telefone", "E-mail", "Chave aleatória"];
const ITENS_ESTRUTURA = ["Grids e iluminação", "Disciplinadores", "Mesas e cadeiras", "Toalhas de mesa", "Som",
  "Lonas do evento", "Aplicador de lonas", "Medalhas", "Troféus", "Ambulância", "Outros"];
const MOTIVOS_REEMBOLSO = ["Desistência do atleta", "Evento cancelado", "Pagamento em duplicidade",
  "Inscrição na categoria errada", "Valor cobrado a mais", "Outros"];
const TIPOS_CUSTO_PROFESSOR = ["Custo por aluno"];
const MOTIVOS_EQUIPE = ["Premiação – 1º lugar geral", "Premiação – 2º lugar geral", "Premiação – 3º lugar geral",
  "Ajuda de custo", "Outros"];
const VERSAO_ARQUIVO = 1;

const Banco = {
  dados: null,              // {eventos: [], lancamentos: [], orcamentos: [], _seq: {tabela: n}}

  vazio() {
    return { versao: VERSAO_ARQUIVO, ...Object.fromEntries(TABELAS.map(t => [t, []])), _seq: {} };
  },

  _idb() {
    return new Promise((ok, erro) => {
      const r = indexedDB.open("island-financeiro", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("banco");
      r.onsuccess = () => ok(r.result);
      r.onerror = () => erro(r.error);
    });
  },

  async abrir() {
    try {
      const db = await this._idb();
      this.dados = await new Promise((ok, erro) => {
        const r = db.transaction("banco").objectStore("banco").get("principal");
        r.onsuccess = () => ok(r.result || null);
        r.onerror = () => erro(r.error);
      });
    } catch (e) {
      console.error(e);
    }
    if (!this.dados) this.dados = this.vazio();
    for (const t of TABELAS) this.dados[t] = this.dados[t] || [];
    this.dados._seq = this.dados._seq || {};
    // pede ao Safari para não apagar os dados sozinho (quando ele deixa)
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  },

  async gravar() {
    this.dados.alterado_em = new Date().toISOString();
    const db = await this._idb();
    await new Promise((ok, erro) => {
      const tx = db.transaction("banco", "readwrite");
      tx.objectStore("banco").put(this.dados, "principal");
      tx.oncomplete = ok;
      tx.onerror = () => erro(tx.error);
    });
  },

  listar(tabela) { return this.dados[tabela]; },
  achar(tabela, id) { return this.dados[tabela].find(r => r.id === id) || null; },

  async salvar(tabela, valores, id = null, gravar = true) {
    if (id) {
      Object.assign(this.achar(tabela, id), valores);
    } else {
      const seq = this.dados._seq;
      seq[tabela] = Math.max(seq[tabela] || 0, ...this.dados[tabela].map(r => r.id)) + 1;
      id = seq[tabela];
      this.dados[tabela].push({ id, ...valores });
    }
    if (gravar) await this.gravar();
    return id;
  },

  async excluir(tabela, id) {
    this.dados[tabela] = this.dados[tabela].filter(r => r.id !== id);
    await this.gravar();
  },

  // quantos registros usam o evento (como usos_do_evento: não excluir evento em uso)
  usosDoEvento(id) {   // {nome da tela: quantos registros}
    const usos = { "Entradas/Saídas": this.dados.lancamentos.filter(l => l.evento_id === id && !l.origem).length };
    for (const [origem, tabela] of Object.entries(TABELA_DO_SETOR)) {
      usos[ORIGENS_CURTAS[origem]] = this.dados[tabela].filter(r => r.evento_id === id).length;
    }
    return usos;
  },

  // --- saída automática: item pago vira uma saída em Entradas/Saídas (como sincronizar) ---
  sincronizar(origem, id) {
    this.dados.lancamentos = this.dados.lancamentos.filter(l => !(l.origem === origem && l.origem_id === id));
    const r = this.achar(TABELA_DO_SETOR[origem], id);
    if (!r || r.status !== PAGO) return;
    const ev = r.evento_id ? this.achar("eventos", r.evento_id) : null;
    const seq = this.dados._seq;
    seq.lancamentos = Math.max(seq.lancamentos || 0, ...this.dados.lancamentos.map(l => l.id)) + 1;
    this.dados.lancamentos.push({
      id: seq.lancamentos, tipo: "saida",
      data: r.data_pagamento || r.data || (ev && ev.data) || hojeIso(),   // mesma ordem de data_da_saida
      categoria: CATEGORIA_DO_SETOR[origem], descricao: descreverSaida(origem, r, ev, this),
      valor: valorDoItem(origem, r), forma: r.forma, evento_id: r.evento_id || null, origem, origem_id: id,
    });
  },

  async salvarPagamento(origem, valores, id = null) {
    const novoId = await this.salvar(TABELA_DO_SETOR[origem], valores, id, false);
    this.sincronizar(origem, novoId);
    await this.gravar();
    return novoId;
  },

  async excluirPagamento(origem, id) {
    const t = TABELA_DO_SETOR[origem];
    this.dados[t] = this.dados[t].filter(r => r.id !== id);
    this.sincronizar(origem, id);
    await this.gravar();
  },

  // sem chave no formulário, reaproveita a última chave Pix de quem recebe (como chave_pix_de)
  chavePixDe(tabela, coluna, nome, dados) {
    if (nome && !dados.chave_pix) {
      const anterior = [...this.dados[tabela]].reverse().find(r => r[coluna] === nome && r.chave_pix);
      if (anterior) { dados.chave_pix = anterior.chave_pix; dados.tipo_pix = dados.tipo_pix || anterior.tipo_pix; }
    }
    if (dados.chave_pix && !dados.tipo_pix) return "Escolha o tipo da chave Pix (CPF, Telefone, E-mail...).";
    return validarPix(dados.tipo_pix, dados.chave_pix);
  },

  nomes(tabela, coluna) {
    return [...new Set(this.dados[tabela].map(r => r[coluna]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  },

  metas(eventoId) {
    return Object.fromEntries(this.dados.orcamentos.filter(o => o.evento_id === eventoId)
      .map(o => [o.setor, o.valor]));
  },

  async salvarMetas(eventoId, metas) {
    this.dados.orcamentos = this.dados.orcamentos.filter(o => o.evento_id !== eventoId);
    for (const [setor, valor] of Object.entries(metas)) {
      if (valor > 0) this.dados.orcamentos.push({ evento_id: eventoId, setor, valor: Math.round(valor * 100) / 100 });
    }
    await this.gravar();
  },

  categorias(tipo) {   // as de sempre + as que o usuário já digitou
    const lista = [...CATEGORIAS[tipo]];
    for (const l of this.dados.lancamentos) {
      if (l.tipo === tipo && !lista.includes(l.categoria)) lista.push(l.categoria);
    }
    return lista;
  },

  // --- cópia de segurança: arquivo .json com o banco inteiro ---
  exportar() {
    return new Blob([JSON.stringify({ app: "island-financeiro", ...this.dados }, null, 1)],
      { type: "application/json" });
  },

  async importar(texto) {
    const d = JSON.parse(texto);
    if (d.app !== "island-financeiro" || !Array.isArray(d.eventos) || !Array.isArray(d.lancamentos)) {
      throw new Error("Este arquivo não é uma cópia do Controle Financeiro Island.");
    }
    delete d.app;
    try {                                     // guarda os dados de agora antes de trocar
      const db = await this._idb();
      db.transaction("banco", "readwrite").objectStore("banco").put(this.dados, "anterior");
    } catch (e) { console.error(e); }
    this.dados = { ...this.vazio(), ...d };
    for (const t of TABELAS) this.dados[t] = this.dados[t] || [];
    await this.gravar();
  },

  async exemplo() {
    this.dados = this.vazio();
    const ev1 = await this.salvar("eventos", { nome: "Campeonato Maranhense 2026", data: "2026-11-08", local: "Ginásio Castelinho", observacao: "" });
    const ev2 = await this.salvar("eventos", { nome: "Copa São Luís", data: "2026-10-12", local: "Ginásio Costa Rodrigues", observacao: "" });
    const L = (tipo, data, categoria, descricao, valor, forma, evento_id, origem = null) =>
      this.dados.lancamentos.push({ id: this.dados.lancamentos.length + 1, tipo, data, categoria, descricao, valor, forma, evento_id, origem, origem_id: origem ? 1 : null });
    L("entrada", "2026-11-05", "Inscrições", "Inscrições online", 8200, "Pix", ev1);
    L("saida", "2026-11-06", "Medalhas", "Medalhas do evento", 2600, "Boleto", ev1);
    L("saida", "2026-11-04", "Aluguel de espaço", "Ginásio", 2500, "Transferência", ev1);
    L("saida", "2026-11-04", "Troféus", "Troféus por equipe", 2100, "Pix", ev1);
    L("entrada", "2026-10-10", "Inscrições", "Inscrições online", 6400, "Pix", ev2);
    L("saida", "2026-10-12", "Arbitragem", "Árbitros", 1800, "Pix", ev2);
    L("saida", "2026-10-12", "Aluguel de espaço", "Ginásio", 1200, "Transferência", ev2);
    this.dados._seq.lancamentos = this.dados.lancamentos.length;
    const pago = (data_pagamento) => ({ status: PAGO, data_pagamento, forma: "Pix" });
    const pend = { status: PENDENTE, data_pagamento: null, forma: "Pix" };
    const P = async (origem, valores) => {
      const id = await this.salvar(TABELA_DO_SETOR[origem], { evento_id: ev1, observacao: "", ...valores }, null, false);
      this.sincronizar(origem, id);
    };
    await P("absoluto", { atleta: "Atleta Exemplo A", academia: "Equipe A", faixa: "Preta", divisao: "Adulto Masculino", recebedor: "Atleta Exemplo A", tipo_pix: "E-mail", chave_pix: "atleta.a@exemplo.com", valor: 1500, ...pago("2026-11-08") });
    await P("absoluto", { atleta: "Atleta Exemplo B", academia: "Equipe B", faixa: "Marrom", divisao: "Adulto Feminino", recebedor: "Atleta Exemplo B", tipo_pix: "E-mail", chave_pix: "atleta.b@exemplo.com", valor: 800, ...pend });
    await P("almoco", { data: "2026-11-08", fornecedor: "Restaurante Exemplo", qtd_staff: 12, qtd_arbitros: 10, qtd_mesarios: 8, qtd_outros: 2, valor_unitario: 25, ...pago("2026-11-08") });
    await P("estrutura", { data: "2026-11-07", item: "Grids e iluminação", descricao: "4 torres de LED", fornecedor: "Fornecedor Exemplo", quantidade: 1, valor_unitario: 3800, ...pago("2026-11-07") });
    await P("estrutura", { data: "2026-11-07", item: "Mesas e cadeiras", descricao: "", fornecedor: "Locadora Exemplo", quantidade: 20, valor_unitario: 15, ...pend });
    await P("arbitragem", { data: "2026-11-08", nome: "Árbitro Exemplo", cargo: "Árbitro", diarias: 2, valor_diaria: 240, tipo_pix: "CPF", chave_pix: "123.456.789-09", ...pago("2026-11-08") });
    await P("arbitragem", { data: "2026-11-08", nome: "Coordenadora Exemplo", cargo: "Coordenador de Arbitragem", diarias: 2, valor_diaria: 240, tipo_pix: "", chave_pix: "", ...pago("2026-11-08") });
    await P("professor", { data: "2026-11-08", professor: "Professor Exemplo", academia: "Equipe A", tipo_custo: "Custo por aluno", descricao: "12 alunos", tipo_pix: "Telefone", chave_pix: "(98) 99999-1234", valor: 600, ...pago("2026-11-08") });
    await P("equipe", { data: "2026-11-08", equipe: "Equipe A", motivo: "Premiação – 1º lugar geral", responsavel: "Responsável Exemplo", tipo_pix: "", chave_pix: "", valor: 2000, ...pago("2026-11-08") });
    await P("reembolso", { data: "2026-11-09", cliente: "Cliente Exemplo", cpf: "", motivo: "Desistência do atleta", valor_pago: 150, valor: 120, tipo_pix: "", chave_pix: "", ...pago("2026-11-09") });
    for (const [nome, funcao, st] of [["Pessoa Exemplo 1", "Chamador", pago("2026-11-08")], ["Pessoa Exemplo 2", "Mesário", pago("2026-11-08")], ["Pessoa Exemplo 3", "Segurança", pend]]) {
      const f = await this.salvar("funcionarios", { nome, funcao: "", vinculo: "Diarista / por evento", valor_base: 150, telefone: "", pix: "", ativo: 1 }, null, false);
      await P("funcionario", { funcionario_id: f, funcao, referencia: "Diária", valor: 150, ...st });
    }
    this.dados.orcamentos = [["absoluto", 2000], ["almoco", 850], ["arbitragem", 1500], ["estrutura", 3000]]
      .map(([setor, valor]) => ({ evento_id: ev1, setor, valor }));
    await this.gravar();
  },
};

// --- formatos (iguais aos do programa) ---
const brl = v => (v < 0 ? "-" : "") + "R$ " + Math.abs(v).toLocaleString("pt-BR",
  { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtData = iso => iso ? iso.split("-").reverse().join("/") : "";
const hojeIso = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function lerValor(texto) {   // "1.234,56", "1234,56" ou "1234.56" -> 1234.56
  let t = String(texto).trim().replace(/[R$\s]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const v = Number(t);
  return Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN;
}

function corOrcamento(gasto, meta) {   // igual a cor_orcamento do programa
  if (gasto > meta + 0.004) return "var(--vermelho)";
  if (gasto >= 0.9 * meta) return "var(--alerta)";
  return "var(--marca)";
}

// --- regras dos setores (iguais às do programa) ---
const refeicoes = r => ["qtd_staff", "qtd_arbitros", "qtd_mesarios", "qtd_outros"].reduce((t, k) => t + (Number(r[k]) || 0), 0);
const arred = v => Math.round(v * 100) / 100;
function valorDoItem(origem, r) {
  if (origem === "almoco") return arred(refeicoes(r) * (r.valor_unitario || 0));
  if (origem === "estrutura") return arred((r.quantidade || 0) * (r.valor_unitario || 0));
  if (origem === "arbitragem") return arred((r.diarias || 0) * (r.valor_diaria || 0));
  return r.valor || 0;
}
function descreverSaida(origem, r, ev, banco) {
  const comEv = partes => (ev ? [...partes, ev.nome] : partes).join(" — ");
  if (origem === "absoluto") {
    let quem = r.atleta + (r.academia ? ` (${r.academia})` : "");
    if (r.recebedor && r.recebedor !== r.atleta) quem += ` — recebedor: ${r.recebedor}`;
    return `Prêmio absoluto — ${quem} — ${ev ? ev.nome : ""}`;
  }
  if (origem === "almoco") return "Alimentação — " + comEv([`${refeicoes(r)} refeições`, ...(r.fornecedor ? [r.fornecedor] : [])]);
  if (origem === "estrutura") return "Estrutura — " + comEv([r.item, ...[r.descricao, r.fornecedor].filter(Boolean)]);
  if (origem === "professor") return "Professor — " + comEv([r.tipo_custo, r.professor + (r.academia ? ` (${r.academia})` : ""), ...(r.descricao ? [r.descricao] : [])]);
  if (origem === "equipe") return "Equipe — " + comEv([r.equipe, r.motivo, ...(r.responsavel ? [`recebedor: ${r.responsavel}`] : [])]);
  if (origem === "arbitragem") {
    const d = Number(r.diarias) || 0;
    return "Arbitragem — " + comEv([`${r.nome} (${r.cargo})`, `${d.toLocaleString("pt-BR")} ${d === 1 ? "diária" : "diárias"}`]);
  }
  if (origem === "reembolso") return "Reembolso — " + comEv([r.cliente, r.motivo]);
  if (origem === "funcionario") {
    const f = banco.achar("funcionarios", r.funcionario_id) || { nome: "?" };
    const exerceu = r.funcao || f.funcao;
    return `Pagamento — ${f.nome}${exerceu ? ` (${exerceu})` : ""} — ${r.referencia}`;
  }
  return "";
}
function validarPix(tipo, chave) {   // igual a validar_pix
  if (!chave) return null;
  const dig = chave.replace(/\D/g, "");
  if (tipo === "CPF" && dig.length !== 11) return "A chave Pix do tipo CPF precisa ter 11 números.";
  if (tipo === "CNPJ" && dig.length !== 14) return "A chave Pix do tipo CNPJ precisa ter 14 números.";
  if (tipo === "Telefone" && ![10, 11, 12, 13].includes(dig.length)) return "A chave Pix do tipo Telefone precisa ter DDD + número, ex.: (98) 99999-1234.";
  if (tipo === "E-mail" && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(chave)) return "A chave Pix do tipo E-mail não parece um e-mail válido.";
  if (tipo === "Chave aleatória" && !/^[0-9a-fA-F-]{32,36}$/.test(chave)) return "A chave aleatória tem 32 letras/números (ex.: 1a2b3c4d-...).";
  return null;
}
