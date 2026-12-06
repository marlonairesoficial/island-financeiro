// App web (iPad) do Controle Financeiro Island: casca, navegação, Painel, Entradas, Saídas e Eventos.
"use strict";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto",
  "Setembro", "Outubro", "Novembro", "Dezembro"];

// páginas do menu: [título, chave/ícone, pronta?]
const PAGINAS = [
  ["Geral"], ["Painel", "painel", true],
  ["Caixa"], ["Entradas", "entradas", true], ["Saídas", "saidas", true], ["Reembolso de Clientes", "reembolso", true],
  ["Pagamentos do evento"], ["Absolutos", "absolutos", true], ["Alimentação", "alimentacao", true],
  ["Estrutura", "estrutura", true], ["Arbitragem", "arbitragem", true], ["Custos de Professores", "professores", true],
  ["Pagamento por Equipes", "equipes", true],
  ["Cadastros"], ["Funcionários", "funcionarios", true], ["Eventos", "eventos", true],
];

// ---------------------------------------------------------------- avisos e diálogos
let tempoAviso;
function aviso(texto) {
  const a = $("aviso");
  a.textContent = texto; a.classList.add("visivel");
  clearTimeout(tempoAviso); tempoAviso = setTimeout(() => a.classList.remove("visivel"), 3200);
}

function confirmar(titulo, texto, botao = "Excluir", classe = "bt perigo cheio-perigo") {
  const d = $("dlg-confirma");
  $("conf-titulo").textContent = titulo; $("conf-texto").textContent = texto; $("conf-sim").textContent = botao;
  $("conf-sim").className = classe;
  d.returnValue = "";
  d.showModal();
  return new Promise(ok => d.addEventListener("close", () => ok(d.returnValue === "sim"), { once: true }));
}

// ---------------------------------------------------------------- tema e menu
function aplicarTema(escuro) {
  document.documentElement.classList.toggle("escuro", escuro);
  $("op-tema-txt").textContent = escuro ? "Modo claro" : "Modo escuro";
  document.querySelector('meta[name="theme-color"]').content = escuro ? "#001f66" : "#0033a0";
  localStorage.setItem("tema", escuro ? "escuro" : "claro");
}

function montarMenu() {
  $("abas").innerHTML = PAGINAS.map(([titulo, chave, pronta]) => !chave
    ? `<div class="grupo">${titulo}</div>`
    : `<button data-pagina="${chave}" class="${pronta ? "" : "em-breve"}"><i class="ico" style="--i:url(icones/${chave}.svg)"></i>${titulo}</button>`).join("");
  $("abas").onclick = e => { const b = e.target.closest("button"); if (b) location.hash = b.dataset.pagina; };
  // a gaveta só anima quando a pessoa toca (não ao girar o iPad)
  const gaveta = abrir => {
    document.body.classList.add("deslizando");
    document.body.classList.toggle("menu-aberto", abrir);
    setTimeout(() => document.body.classList.remove("deslizando"), 250);
  };
  $("bt-menu").onclick = () => gaveta(true);
  $("fundo-menu").onclick = () => gaveta(false);
}

function atualizarStatusCopia() {
  const ultima = localStorage.getItem("ultima_copia");
  const dias = ultima ? Math.floor((Date.now() - Number(ultima)) / 864e5) : null;
  const s = $("status-copia");
  if (dias === null) { s.textContent = "● Nenhuma cópia salva ainda"; s.className = "copia alerta"; }
  else if (dias >= 7) { s.textContent = `● Última cópia há ${plural(dias, "dia", "dias")}`; s.className = "copia alerta"; }
  else { s.textContent = "● Cópia de segurança em dia"; s.className = "copia"; }
}

function montarOpcoes() {
  const d = $("dlg-opcoes");
  $("bt-opcoes").onclick = () => {
    const n = Banco.dados.lancamentos.length, ev = Banco.dados.eventos.length;
    $("op-info").textContent = `Neste aparelho: ${plural(ev, "evento", "eventos")} e ${plural(n, "lançamento", "lançamentos")}.`;
    document.body.classList.remove("menu-aberto");
    d.showModal();
  };
  $("op-tema").onclick = () => { aplicarTema(!document.documentElement.classList.contains("escuro")); d.close(); };
  $("op-salvar").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(Banco.exportar());
    const agora = new Date();
    a.download = `island-financeiro_${hojeIso()}_${String(agora.getHours()).padStart(2, "0")}${String(agora.getMinutes()).padStart(2, "0")}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    localStorage.setItem("ultima_copia", Date.now()); atualizarStatusCopia();
    d.close(); aviso("Cópia salva. Guarde o arquivo no iCloud Drive ou no Google Drive.");
  };
  $("op-restaurar").onclick = () => $("arquivo-copia").click();
  $("arquivo-copia").onchange = async e => {
    const arq = e.target.files[0]; e.target.value = "";
    if (!arq) return;
    d.close();
    if (!await confirmar("Receber dados", `Trocar os dados deste iPad pelos do arquivo "${arq.name}"? Os dados de agora ficam guardados como cópia anterior.`, "Receber", "bt cheio")) return;
    try { await Banco.importar(await arq.text()); aviso("Dados recebidos."); mostrar(); }
    catch (erro) { aviso(erro.message || "Não foi possível ler o arquivo."); }
  };
  $("op-exemplo").onclick = async () => {
    d.close();
    if (Banco.dados.lancamentos.length && !await confirmar("Dados de exemplo",
      "Os dados atuais serão trocados pelo evento de exemplo. Salve uma cópia antes se quiser guardá-los.", "Trocar")) return;
    await Banco.exemplo(); aviso("Dados de exemplo carregados."); mostrar();
  };
}

// ---------------------------------------------------------------- evento escolhido
function eventosOrdenados() {
  return [...Banco.listar("eventos")].sort((a, b) => (b.data || "").localeCompare(a.data || "") || b.id - a.id);
}
function eventoAtual() {
  const id = Number(localStorage.getItem("evento"));
  const evs = eventosOrdenados();
  return evs.find(e => e.id === id) || evs[0] || null;
}
const rotuloEvento = e => e.data ? `${e.nome} — ${fmtData(e.data)}` : e.nome;
function saldoDoEvento(id) {
  return Banco.listar("lancamentos").filter(l => l.evento_id === id)
    .reduce((s, l) => s + (l.tipo === "entrada" ? l.valor : -l.valor), 0);
}
function atualizarSaldoTopo(pagina) {
  const ev = eventoAtual(), s = $("saldo-topo");
  if (pagina === "painel" || !ev) { s.textContent = ""; return; }
  const v = saldoDoEvento(ev.id);
  s.innerHTML = `Saldo do evento <b class="${v < 0 ? "negativo" : ""}">${brl(v)}</b>`;
}

// ---------------------------------------------------------------- formulário genérico
// campos: {k, rotulo, tipo: texto|data|dinheiro|combo|livre|evento, opcoes, obrigatorio, dica}
let formAtual = null;
function abrirFormulario({ titulo, campos, valores = {}, salvar, excluir, acoes = [] }) {
  const d = $("dlg-form");
  $("form-titulo").textContent = titulo;
  $("form-erro").textContent = "";
  $("form-excluir").hidden = !excluir;
  $("form-acoes").innerHTML = "";
  for (const a of acoes) {
    const b = document.createElement("button");
    b.type = "button"; b.className = `bt acao-${a.classe}`; b.textContent = a.texto; b.onclick = a.fazer;
    $("form-acoes").append(b);
  }
  $("form-campos").innerHTML = campos.map(c => {
    const v = valores[c.k] ?? (c.tipo === "data" && c.hoje ? hojeIso() : c.padrao ?? "");
    const id = `campo-${c.k}`, ob = c.obrigatorio ? " *" : "";
    let entrada;
    if (c.tipo === "combo" || c.tipo === "evento" || c.tipo === "simnao") {
      const ops = c.tipo === "evento"
        ? [["", c.obrigatorio ? "Escolha o evento…" : "Nenhum (avulso)"], ...eventosOrdenados().map(e => [e.id, rotuloEvento(e)])]
        : c.tipo === "simnao" ? [[1, "Sim"], [0, "Não"]]
        : c.opcoes.map(o => Array.isArray(o) ? o : [o, o || "—"]);
      entrada = `<select id="${id}" name="${c.k}">${ops.map(([ov, ot]) =>
        `<option value="${esc(ov)}" ${String(ov) === String(v) ? "selected" : ""}>${esc(ot)}</option>`).join("")}</select>`;
    } else if (c.tipo === "livre") {
      entrada = `<input id="${id}" name="${c.k}" list="lista-${c.k}" value="${esc(v)}" autocomplete="off">
        <datalist id="lista-${c.k}">${c.opcoes.map(o => `<option value="${esc(o)}">`).join("")}</datalist>`;
    } else if (c.tipo === "inteiro") {
      entrada = `<input id="${id}" name="${c.k}" inputmode="numeric" value="${esc(v)}" autocomplete="off">`;
    } else if (c.tipo === "dinheiro") {
      const txt = v === "" || v === null ? "" : Number(v).toLocaleString("pt-BR", { minimumFractionDigits: 2 });
      entrada = `<div class="dinheiro"><span>R$</span><input id="${id}" name="${c.k}" inputmode="decimal" value="${esc(txt)}" placeholder="0,00" autocomplete="off"></div>`;
    } else {
      entrada = `<input id="${id}" name="${c.k}" type="${c.tipo === "data" ? "date" : "text"}" value="${esc(v)}" autocomplete="off">`;
    }
    return `<label class="campo"><span>${esc(c.rotulo)}${ob}</span>${entrada}${c.dica ? `<small>${esc(c.dica)}</small>` : ""}</label>`;
  }).join("");
  formAtual = { campos, salvar, excluir };
  d.showModal();
  const primeiro = d.querySelector(".campo input, .campo select");
  if (primeiro && matchMedia("(pointer: fine)").matches) primeiro.focus();
}

$("form").addEventListener("submit", async e => {
  e.preventDefault();
  const { campos, salvar } = formAtual, dados = {};
  for (const c of campos) {
    let v = $(`campo-${c.k}`).value.trim();
    if (c.obrigatorio && !v) { $("form-erro").textContent = `Preencha "${c.rotulo}".`; $(`campo-${c.k}`).focus(); return; }
    if (c.tipo === "dinheiro" && v) {
      v = lerValor(v);
      if (!(v > 0)) { $("form-erro").textContent = `"${c.rotulo}" precisa ser um valor maior que zero (ex.: 150,00).`; $(`campo-${c.k}`).focus(); return; }
    }
    if (c.tipo === "inteiro" && v) {
      v = Number(v.replace(",", "."));
      if (!Number.isFinite(v) || v < 0) { $("form-erro").textContent = `"${c.rotulo}" precisa ser um número.`; $(`campo-${c.k}`).focus(); return; }
    }
    if (c.tipo === "evento") v = v ? Number(v) : null;
    if (c.tipo === "simnao") v = Number(v);
    dados[c.k] = v === "" ? null : v;
  }
  const erro = await salvar(dados);
  if (erro) { $("form-erro").textContent = erro; return; }
  $("dlg-form").close();
  mostrar();
});
document.querySelectorAll("[data-fechar]").forEach(b => b.onclick = () => b.closest("dialog").close());
$("form-excluir").onclick = async () => {
  const sair = await formAtual.excluir();
  if (sair) { $("dlg-form").close(); mostrar(); }
};

// ---------------------------------------------------------------- lista genérica
// cfg: {colunas:[{k, titulo, classe, estreita, html}], linhas(filtros), resumo(linhas),
//       filtros: [{k, rotulo, opcoes()}], novo(), editar(id), vazio: {texto, botao}}
const estadoLista = {};
function paginaLista(chave, cfg) {
  const est = estadoLista[chave] = estadoLista[chave] || { busca: "", filtros: {} };
  const p = $("pagina");
  p.innerHTML = (cfg.antes ? cfg.antes() : "") + `
    <div class="barra-lista">
      <button class="bt cheio" id="bt-novo">＋ Novo</button>
      <span class="mais-caixa"><button class="bt" id="bt-mais" aria-haspopup="true" aria-expanded="false">Mais ▾</button>
        <span class="menu-mais" id="menu-mais" hidden><button id="mais-csv">Exportar para Excel (CSV)</button></span></span>
      <span class="espaco"></span>
      ${cfg.filtros.map(f => `<label class="filtro">${f.rotulo}<select data-filtro="${f.k}">${f.opcoes().map(([v, t]) =>
        `<option value="${esc(v)}" ${String(est.filtros[f.k] ?? "") === String(v) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}
    </div>
    <div class="cartao tabela-cartao">
      <label class="busca"><i class="ico" style="--i:url(icones/lupa.svg)"></i>
        <input id="busca" type="search" placeholder="Buscar" value="${esc(est.busca)}" autocomplete="off" aria-label="Buscar"></label>
      <div id="corpo-lista"></div>
    </div>
    <p class="resumo" id="resumo-lista"></p>`;
  $("bt-novo").onclick = cfg.novo;
  $("bt-mais").onclick = e => {
    e.stopPropagation();
    const m = $("menu-mais"); m.hidden = !m.hidden; $("bt-mais").setAttribute("aria-expanded", String(!m.hidden));
    if (!m.hidden) document.addEventListener("click", () => { m.hidden = true; }, { once: true });
  };
  $("mais-csv").onclick = () => exportarCsv(cfg, est);
  p.querySelectorAll("[data-filtro]").forEach(s => s.onchange = () => { est.filtros[s.dataset.filtro] = s.value; desenharLista(cfg, est); });
  $("busca").oninput = e => { est.busca = e.target.value; desenharLista(cfg, est); };
  if (cfg.depois) cfg.depois(p);
  p.querySelectorAll("[data-filtro]").forEach(s => s.addEventListener("change", () => { if (cfg.antes) mostrar(); }));
  desenharLista(cfg, est);
}

const semAcento = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
function linhasFiltradas(cfg, est) {
  const termo = semAcento(est.busca.trim());
  return cfg.linhas(est.filtros).filter(l => !termo || cfg.colunas.some(c => semAcento(l[c.k]).includes(termo)));
}

function desenharLista(cfg, est) {
  const linhas = linhasFiltradas(cfg, est);
  const corpo = $("corpo-lista");
  if (!cfg.linhas({}).length) {
    corpo.innerHTML = `<div class="vazio"><p>${cfg.vazio.texto}</p><button class="bt" id="bt-vazio">${cfg.vazio.botao}</button></div>`;
    $("bt-vazio").onclick = cfg.novo; $("resumo-lista").textContent = ""; return;
  }
  if (!linhas.length) {
    corpo.innerHTML = `<div class="vazio"><p>Nada encontrado com essa busca ou filtro.</p></div>`;
    $("resumo-lista").textContent = ""; return;
  }
  corpo.innerHTML = `<table class="tabela"><thead><tr>${cfg.colunas.map(c =>
    `<th class="${c.classe || ""} ${c.estreita ? "some-estreito" : ""}">${c.titulo}</th>`).join("")}</tr></thead>
    <tbody>${linhas.map(l => `<tr data-id="${l.id}" tabindex="0">${cfg.colunas.map(c =>
      `<td class="${c.classe || ""} ${c.estreita ? "some-estreito" : ""}">${c.html ? c.html(l) : esc(l[c.k])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  corpo.querySelectorAll("tr[data-id]").forEach(tr => {
    tr.onclick = () => cfg.editar(Number(tr.dataset.id));
    tr.onkeydown = e => { if (e.key === "Enter") cfg.editar(Number(tr.dataset.id)); };
  });
  $("resumo-lista").textContent = cfg.resumo(linhas);
}

function exportarCsv(cfg, est) {
  const linhas = linhasFiltradas(cfg, est);
  const cel = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const txt = "﻿" + [cfg.colunasCsv.map(c => cel(c.titulo)).join(";"),
    ...linhas.map(l => cfg.colunasCsv.map(c => cel(c.csv ? c.csv(l) : l[c.k])).join(";"))].join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" }));
  a.download = `${cfg.arquivo}_${hojeIso()}.csv`; a.click();
  $("menu-mais").hidden = true;
}

// ---------------------------------------------------------------- Entradas e Saídas
function paginaLancamentos(tipo) {
  const palavra = tipo === "entrada" ? "entrada" : "saída";
  const Palavra = palavra[0].toUpperCase() + palavra.slice(1);
  const camposLanc = () => [
    { k: "data", rotulo: "Data", tipo: "data", obrigatorio: true, hoje: true },
    { k: "categoria", rotulo: "Categoria", tipo: "livre", obrigatorio: true, opcoes: Banco.categorias(tipo), dica: "escolha ou digite" },
    { k: "descricao", rotulo: "Descrição", tipo: "texto" },
    { k: "valor", rotulo: "Valor", tipo: "dinheiro", obrigatorio: true },
    { k: "forma", rotulo: "Forma de pagamento", tipo: "combo", opcoes: FORMAS, padrao: "Pix" },
    { k: "evento_id", rotulo: "Evento (opcional)", tipo: "evento", padrao: eventoAtual()?.id ?? "" },
  ];
  const salvar = id => async dados => {
    if (dados.evento_id) localStorage.setItem("evento", dados.evento_id);
    await Banco.salvar("lancamentos", { ...dados, tipo, ...(id ? {} : { origem: null, origem_id: null }) }, id);
    aviso(id ? "Alterações salvas." : `${Palavra} lançada.`);
  };
  const editar = id => {
    const r = Banco.achar("lancamentos", id);
    if (r.origem) {
      aviso(`Lançamento automático da aba "${ORIGENS_CURTAS[r.origem] || r.origem}". Para alterar, use aquela aba.`);
      return;
    }
    abrirFormulario({
      titulo: `Editar ${palavra}`, campos: camposLanc(), valores: r, salvar: salvar(id),
      excluir: async () => {
        if (!await confirmar(`Excluir ${palavra}`, `Excluir "${r.categoria}" de ${brl(r.valor)}? Essa ação não pode ser desfeita.`)) return false;
        await Banco.excluir("lancamentos", id); aviso(`${Palavra} excluída.`); return true;
      },
    });
  };
  const nomeEv = Object.fromEntries(Banco.listar("eventos").map(e => [e.id, e.nome]));
  paginaLista(tipo, {
    arquivo: tipo === "entrada" ? "entradas" : "saidas",
    colunas: [
      { k: "dataTxt", titulo: "Data", classe: "nowrap" },
      { k: "categoria", titulo: "Categoria" },
      { k: "descricao", titulo: "Descrição", estreita: true },
      { k: "evento", titulo: "Evento", estreita: true },
      { k: "forma", titulo: "Forma", estreita: true },
      { k: "origemTxt", titulo: "Origem", estreita: true },
      { k: "valorTxt", titulo: "Valor", classe: "num" },
    ],
    colunasCsv: [{ k: "dataTxt", titulo: "Data" }, { k: "categoria", titulo: "Categoria" }, { k: "descricao", titulo: "Descrição" },
      { k: "evento", titulo: "Evento" }, { k: "forma", titulo: "Forma" }, { k: "origemTxt", titulo: "Origem" },
      { titulo: "Valor", csv: l => l.valor.toFixed(2).replace(".", ",") }],
    filtros: [
      { k: "evento", rotulo: "Evento", opcoes: () => [["", "Todos"], ["avulso", "Sem evento (avulsos)"], ...eventosOrdenados().map(e => [e.id, rotuloEvento(e)])] },
      { k: "categoria", rotulo: "Categoria", opcoes: () => [["", "Todas"], ...Banco.categorias(tipo).map(c => [c, c])] },
    ],
    linhas: f => Banco.listar("lancamentos").filter(l => l.tipo === tipo
      && (!f.evento || (f.evento === "avulso" ? !l.evento_id : l.evento_id === Number(f.evento)))
      && (!f.categoria || l.categoria === f.categoria))
      .sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id)
      .map(l => ({ ...l, dataTxt: fmtData(l.data), evento: nomeEv[l.evento_id] || "", valorTxt: brl(l.valor),
        origemTxt: l.origem ? ORIGENS_CURTAS[l.origem] || l.origem : "Manual" })),
    resumo: ls => `${plural(ls.length, "lançamento", "lançamentos")} · Total: ${brl(ls.reduce((s, l) => s + l.valor, 0))}`,
    novo: () => abrirFormulario({ titulo: `Nova ${palavra}`, campos: camposLanc(), salvar: salvar(null) }),
    editar,
    vazio: { texto: `Nenhuma ${palavra} lançada ainda.`, botao: `Lançar a primeira ${palavra}` },
  });
}

// ---------------------------------------------------------------- Eventos
function paginaEventos() {
  const campos = [
    { k: "nome", rotulo: "Nome do evento", tipo: "texto", obrigatorio: true, dica: "ex.: Island Pro 2027" },
    { k: "data", rotulo: "Data", tipo: "data" },
    { k: "local", rotulo: "Local", tipo: "texto" },
    { k: "observacao", rotulo: "Observação", tipo: "texto" },
  ];
  const salvar = id => async dados => {
    const novoId = await Banco.salvar("eventos", dados, id);
    if (!id) localStorage.setItem("evento", novoId);
    aviso(id ? "Alterações salvas." : "Evento cadastrado.");
  };
  paginaLista("eventos", {
    arquivo: "eventos",
    colunas: [{ k: "nome", titulo: "Evento" }, { k: "dataTxt", titulo: "Data", classe: "nowrap" },
      { k: "local", titulo: "Local", estreita: true }, { k: "saldoTxt", titulo: "Saldo", classe: "num",
        html: l => `<span class="${l.saldo < 0 ? "negativo" : ""}">${esc(l.saldoTxt)}</span>` }],
    colunasCsv: [{ k: "nome", titulo: "Evento" }, { k: "dataTxt", titulo: "Data" }, { k: "local", titulo: "Local" },
      { titulo: "Saldo", csv: l => l.saldo.toFixed(2).replace(".", ",") }],
    filtros: [],
    linhas: () => eventosOrdenados().map(e => {
      const saldo = saldoDoEvento(e.id);
      return { ...e, dataTxt: fmtData(e.data), saldo, saldoTxt: brl(saldo) };
    }),
    resumo: ls => plural(ls.length, "evento", "eventos"),
    novo: () => abrirFormulario({ titulo: "Novo evento", campos, salvar: salvar(null) }),
    editar: id => {
      const r = Banco.achar("eventos", id);
      abrirFormulario({
        titulo: "Editar evento", campos, valores: r, salvar: salvar(id),
        excluir: async () => {
          const usados = Object.entries(Banco.usosDoEvento(id)).filter(([, n]) => n).map(([t, n]) => `${n} em ${t}`);
          if (usados.length) { $("form-erro").textContent = `O evento está sendo usado: ${usados.join(", ")}. Remova esses registros antes.`; return false; }
          if (!await confirmar("Excluir evento", `Excluir o evento "${r.nome}"? Essa ação não pode ser desfeita.`)) return false;
          await Banco.excluir("eventos", id); aviso("Evento excluído."); return true;
        },
      });
    },
    vazio: { texto: "Nenhum evento cadastrado. O saldo e o Painel são sempre de um evento.", botao: "Cadastrar o primeiro evento" },
  });
}

// ---------------------------------------------------------------- Painel
const filtroPainel = { mes: "", ano: "", tabelas: false };
function paginaPainel() {
  const p = $("pagina"), ev = eventoAtual();
  if (!ev) {
    p.innerHTML = `<div class="vazio grande"><p>Cadastre o primeiro evento para ver o Painel.</p>
      <button class="bt cheio" id="bt-1o-evento">Cadastrar evento</button>
      <button class="bt link" id="bt-ver-exemplo">ou ver com dados de exemplo</button></div>`;
    $("bt-1o-evento").onclick = () => { location.hash = "eventos"; setTimeout(() => $("bt-novo").click(), 0); };
    $("bt-ver-exemplo").onclick = async () => { await Banco.exemplo(); mostrar(); };
    return;
  }
  const anos = [...new Set(Banco.listar("lancamentos").map(l => l.data.slice(0, 4)))].sort().reverse();
  p.innerHTML = `
    <div class="filtros">
      <label>Evento <select id="f-evento">${eventosOrdenados().map(e => `<option value="${e.id}" ${e.id === ev.id ? "selected" : ""}>${esc(rotuloEvento(e))}</option>`).join("")}</select></label>
      <label>Mês <select id="f-mes"><option value="">Todos</option>${MESES.map((m, i) => `<option value="${i + 1}" ${String(i + 1) === filtroPainel.mes ? "selected" : ""}>${m}</option>`).join("")}</select></label>
      <label>Ano <select id="f-ano"><option value="">Todos</option>${anos.map(a => `<option ${a === filtroPainel.ano ? "selected" : ""}>${a}</option>`).join("")}</select></label>
    </div>
    <section class="numeros" aria-label="Resumo do evento">
      <div><span>Entradas</span><strong id="n-entradas"></strong><small class="recorte"></small></div>
      <div><span>Saídas</span><strong id="n-saidas"></strong><small class="recorte"></small></div>
      <div><span>Saldo do evento</span><strong id="n-saldo"></strong><small>entradas menos saídas</small></div>
    </section>
    <div class="cab-secao"><h2>Valores já pagos</h2><span class="mudo" id="orcamento"></span>
      <button class="bt" id="bt-metas">Editar metas</button></div>
    <section class="cartao setores" id="setores"></section>
    <div class="acoes">
      <button class="bt" id="bt-modo">${filtroPainel.tabelas ? "Ver gráficos" : "Ver tabelas"}</button>
      <button class="bt cheio" id="bt-comparativo">Comparativo</button>
      <button class="bt cheio" id="bt-relatorio">Relatório para apresentação</button>
    </div>
    <section class="graficos tabelas-painel" id="tabelas-painel" ${filtroPainel.tabelas ? "" : "hidden"}></section>
    <section class="graficos" id="graficos-painel" ${filtroPainel.tabelas ? "hidden" : ""}>
      <div class="cartao"><div class="cab-cartao"><h3>Gastos por área</h3><span class="mudo" id="total-gastos"></span></div>
        <div id="g-areas" class="barras"></div></div>
      <div class="cartao"><div class="cab-cartao"><h3>Entradas x saídas por evento</h3><span class="mudo">todo o período</span></div>
        <div class="legenda"><i class="q verde"></i>Entradas <i class="q vermelho"></i>Saídas</div>
        <div id="g-eventos" class="colunas"></div></div>
    </section>`;
  $("f-evento").onchange = e => { localStorage.setItem("evento", e.target.value); filtroPainel.mes = filtroPainel.ano = ""; paginaPainel(); };
  $("f-mes").onchange = e => { filtroPainel.mes = e.target.value; desenharPainel(); };
  $("f-ano").onchange = e => { filtroPainel.ano = e.target.value; desenharPainel(); };
  $("bt-metas").onclick = editarMetas;
  $("bt-relatorio").onclick = () => gerarRelatorio(false);
  $("bt-comparativo").onclick = () => gerarRelatorio(true);
  $("bt-modo").onclick = () => {
    filtroPainel.tabelas = !filtroPainel.tabelas;
    $("tabelas-painel").hidden = !filtroPainel.tabelas; $("graficos-painel").hidden = filtroPainel.tabelas;
    $("bt-modo").textContent = filtroPainel.tabelas ? "Ver gráficos" : "Ver tabelas";
  };
  desenharPainel();
}

function editarMetas() {
  const ev = eventoAtual(), metas = Banco.metas(ev.id);
  abrirFormulario({
    titulo: `Metas — ${ev.nome}`,
    campos: SETORES.map(([origem, titulo]) => ({ k: origem, rotulo: titulo, tipo: "dinheiro" })),
    valores: metas,
    salvar: async dados => {
      await Banco.salvarMetas(ev.id, Object.fromEntries(Object.entries(dados).map(([k, v]) => [k, v || 0])));
      aviso("Metas salvas.");
    },
  });
}

function desenharPainel() {
  const ev = eventoAtual(), mes = Number(filtroPainel.mes), ano = filtroPainel.ano;
  const todos = Banco.listar("lancamentos");
  const doEvento = todos.filter(l => l.evento_id === ev.id);
  const noPeriodo = doEvento.filter(l => (!mes || Number(l.data.slice(5, 7)) === mes) && (!ano || l.data.startsWith(ano)));
  const soma = (ls, tipo) => ls.filter(l => l.tipo === tipo).reduce((s, l) => s + l.valor, 0);
  const ent = soma(noPeriodo, "entrada"), sai = soma(noPeriodo, "saida");
  $("n-entradas").textContent = brl(ent);
  $("n-saidas").textContent = brl(sai);
  const saldo = saldoDoEvento(ev.id);              // saldo é sempre do evento inteiro
  $("n-saldo").textContent = brl(saldo);
  $("n-saldo").classList.toggle("negativo", saldo < 0);
  document.querySelectorAll(".recorte").forEach(s => { s.textContent = mes || ano ? "no período" : "evento inteiro"; });

  const metas = Banco.metas(ev.id);
  let pagoComMeta = 0, totalMetas = 0;
  $("setores").innerHTML = SETORES.map(([origem, titulo, chave]) => {
    const ls = noPeriodo.filter(l => l.tipo === "saida" && l.origem === origem);
    const total = ls.reduce((s, l) => s + l.valor, 0), meta = metas[origem];
    let rodape = plural(ls.length, "pagamento", "pagamentos"), barra = "";
    if (meta) {
      pagoComMeta += total; totalMetas += meta;
      const pct = Math.round(total / meta * 100), cor = corOrcamento(total, meta);
      barra = `<div class="trilho"><i style="width:${Math.min(100, pct)}%;background:${cor}"></i></div>`;
      rodape = `<span style="color:${cor === "var(--marca)" ? "var(--suave)" : cor}">meta ${brl(meta)} · ${pct}%</span>`;
    }
    return `<div class="setor"><span class="nome"><i class="bolinha" style="background:var(--setor-${chave})"></i>${titulo}</span>
      <strong>${brl(total)}</strong>${barra}<small>${rodape}</small></div>`;
  }).join("");
  $("orcamento").textContent = totalMetas ? `Orçamento: pago ${brl(pagoComMeta)} de ${brl(totalMetas)}` : "";

  const porCat = {};
  noPeriodo.filter(l => l.tipo === "saida").forEach(l => { porCat[l.categoria] = (porCat[l.categoria] || 0) + l.valor; });
  let cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  if (cats.length > 4) cats = [...cats.slice(0, 3), ["Outras áreas", cats.slice(3).reduce((s, c) => s + c[1], 0)]];
  const maior = Math.max(1, ...cats.map(c => c[1]));
  $("total-gastos").textContent = "total " + brl(sai);
  $("g-areas").innerHTML = cats.map(([c, v]) => `<div class="barra"><span class="rot">${esc(c)}</span>
    <span class="faixa"><i style="width:${Math.max(2, v / maior * 70)}%"></i><b>${brl(v)}</b>
    <em>${Math.round(v / (sai || 1) * 100)}%</em></span></div>`).join("") || '<p class="mudo">Nenhuma saída no período.</p>';

  const totais = Banco.listar("eventos").map(e => {
    const ls = todos.filter(l => l.evento_id === e.id);
    return [e, soma(ls, "entrada"), soma(ls, "saida")];
  }).sort((a, b) => (a[0].data || "").localeCompare(b[0].data || "")).slice(-6);
  const topo = Math.max(1, ...totais.flatMap(t => [t[1], t[2]]));
  $("g-eventos").innerHTML = totais.map(([e, en, sa]) => `<div class="coluna">
    <div class="par"><i title="Entradas ${brl(en)}" style="height:${en / topo * 100}%;background:var(--verde)"></i>
    <i title="Saídas ${brl(sa)}" style="height:${sa / topo * 100}%;background:var(--vermelho)"></i></div>
    <span>${esc(e.nome)}</span></div>`).join("");
  $("tabelas-painel").innerHTML = tabelasPainel(ev, mes, ano);
}

// ---------------------------------------------------------------- navegação
function mostrar() {
  const chave = location.hash.slice(1) || "painel";
  const pag = PAGINAS.find(p => p[1] === chave) || PAGINAS[1];
  $("titulo").textContent = pag[0];
  document.title = `${pag[0]} — Island Financeiro`;
  document.querySelectorAll("#abas button").forEach(b => {
    const ativa = b.dataset.pagina === pag[1];
    b.classList.toggle("ativa", ativa);
    if (ativa) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  document.body.classList.remove("menu-aberto");
  atualizarSaldoTopo(pag[1]);
  atualizarStatusCopia();
  if (pag[1] === "painel") paginaPainel();
  else if (pag[1] === "entradas") paginaLancamentos("entrada");
  else if (pag[1] === "saidas") paginaLancamentos("saida");
  else if (pag[1] === "eventos") paginaEventos();
  else if (pag[1] === "funcionarios") paginaFuncionarios();
  else if (SETORES_TELAS[pag[1]]) paginaPagamento(pag[1]);
  else $("pagina").innerHTML = `<div class="vazio grande"><p>A tela "${pag[0]}" chega na próxima etapa.</p>
    </div>`;
  window.scrollTo(0, 0);
}

// atalhos de teclado (iPad com teclado): Ctrl/⌘+F busca, Ctrl/⌘+1…9 troca de página
document.addEventListener("keydown", e => {
  if (!(e.ctrlKey || e.metaKey) || document.querySelector("dialog[open]")) return;
  if (e.key.toLowerCase() === "f" && $("busca")) { e.preventDefault(); $("busca").focus(); }
  const n = Number(e.key);
  const prontas = PAGINAS.filter(p => p[1]);
  if (n >= 1 && n <= 9 && prontas[n - 1]) { e.preventDefault(); location.hash = prontas[n - 1][1]; }
});

// Espera todos os scripts (pagamentos.js vem depois deste) antes de mostrar a primeira página.
document.addEventListener("DOMContentLoaded", async function iniciar() {
  const temaUrl = new URLSearchParams(location.search).get("tema");
  aplicarTema((temaUrl || localStorage.getItem("tema")) !== "claro");
  montarMenu();
  montarOpcoes();
  await Banco.abrir();
  window.addEventListener("hashchange", mostrar);
  mostrar();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
});
