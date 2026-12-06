// Relatório para apresentação, Comparativo, "Ver tabelas" do Painel e cupom do prêmio.
// Mesmas contas e textos do programa Windows (gerar_relatorio e gerar_cupom).
// Os dois abrem numa folha branca por cima do app, com "Imprimir ou salvar em PDF".
"use strict";

const IMP = { primaria: "#0033a0", primaria_clara: "#00257a", verde: "#15803d", vermelho: "#b91c1c", texto: "#1e293b" };
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const CUPOM_ORG = "Island Pro Grappling";
const CUPOM_ENDERECO = "", CUPOM_CONTATO = "";

// ---------------------------------------------------------------- contas
const noPeriodo = (l, mes, ano) => (!mes || Number(l.data.slice(5, 7)) === Number(mes)) && (!ano || l.data.startsWith(ano));
const somaTipo = (ls, tipo) => arred(ls.filter(l => l.tipo === tipo).reduce((s, l) => s + l.valor, 0));
const pct1 = (v, total) => String(Math.round(1000 * v / (total || 1)) / 10).replace(".", ",") + "%";

function resumoEvento(evId, mes, ano) {
  const doEv = Banco.listar("lancamentos").filter(l => l.evento_id === evId);
  const per = doEv.filter(l => noPeriodo(l, mes, ano));
  const r = { entradas: somaTipo(per, "entrada"), saidas: somaTipo(per, "saida") };
  r.saldo = arred(somaTipo(doEv, "entrada") - somaTipo(doEv, "saida"));
  r.resultado = arred(r.entradas - r.saidas);
  // o que falta pagar, setor por setor (sem recorte de data)
  r.pend = SETORES.map(([origem, nome]) => {
    const itens = Banco.listar(TABELA_DO_SETOR[origem]).filter(i => i.evento_id === evId && i.status !== PAGO);
    return [nome, itens.length, arred(itens.reduce((s, i) => s + valorDoItem(origem, i), 0))];
  }).filter(p => p[1]);
  return r;
}

function pagosPorSetor(evId) {
  const r = {};
  Banco.listar("lancamentos").filter(l => l.evento_id === evId && l.tipo === "saida" && l.origem)
    .forEach(l => { r[l.origem] = arred((r[l.origem] || 0) + l.valor); });
  return r;
}

function gastosPorArea(evId, mes, ano, limite = 10) {
  const m = {};
  Banco.listar("lancamentos").filter(l => l.evento_id === evId && l.tipo === "saida" && noPeriodo(l, mes, ano))
    .forEach(l => { m[l.categoria] = (m[l.categoria] || 0) + l.valor; });
  let linhas = Object.entries(m).filter(c => c[1] > 0).sort((a, b) => b[1] - a[1]);
  if (linhas.length > limite) linhas = [...linhas.slice(0, limite - 1), ["Outras áreas", linhas.slice(limite - 1).reduce((s, c) => s + c[1], 0)]];
  return linhas;
}

function fluxoMensal(evId, ano) {
  let meses = [];
  if (ano) meses = Array.from({ length: 12 }, (_, i) => [Number(ano), i + 1]);
  else {
    const h = new Date(); let a = h.getFullYear(), m = h.getMonth() + 1;
    for (let i = 0; i < 12; i++) { meses.unshift([a, m]); [a, m] = m === 1 ? [a - 1, 12] : [a, m - 1]; }
  }
  const ls = Banco.listar("lancamentos").filter(l => l.evento_id === evId);
  return meses.map(([a, m]) => {
    const ym = `${a}-${String(m).padStart(2, "0")}`, doMes = ls.filter(l => l.data.startsWith(ym));
    return [`${MESES_CURTOS[m - 1]}/${String(a % 100).padStart(2, "0")}`, somaTipo(doMes, "entrada"), somaTipo(doMes, "saida")];
  });
}

function eventoAnterior(evId) {
  const lista = eventosOrdenados(), i = lista.findIndex(e => e.id === evId);
  return i >= 0 && i + 1 < lista.length ? lista[i + 1] : null;
}

function diferencaTexto(agora, antes, maisEBom, soPct = false, comPct = true) {
  const d = arred(agora - antes);
  if (Math.abs(d) < 0.005) return ["igual", ""];
  const seta = d > 0 ? "▲" : "▼", cls = (d > 0) === maisEBom ? "pos" : "neg";
  if (antes && soPct) return [`${seta} ${Math.abs(d / antes * 100).toFixed(0)}%`, cls];
  const p = antes && comPct ? ` (${d > 0 ? "+" : "−"}${Math.abs(d / antes * 100).toFixed(0)}%)` : "";
  return [`${seta} ${brl(Math.abs(d))}${p}`, cls];
}

// ---------------------------------------------------------------- gráficos (SVG)
function brlCurto(v) {
  let s;
  if (Math.abs(v) >= 1e6) s = (v / 1e6).toFixed(1).replace(/\.0$/, "") + " mi";
  else if (Math.abs(v) >= 1e3) s = (v / 1e3).toFixed(1).replace(/\.0$/, "") + " mil";
  else s = v.toFixed(0);
  return "R$ " + s.replace(".", ",");
}
function passoEixo(maximo, divisoes = 4) {
  if (maximo <= 0) return 1;
  const bruto = maximo / divisoes, base = 10 ** String(Math.trunc(bruto)).length / 10;
  for (const f of [1, 2, 2.5, 5, 10]) if (bruto <= f * base) return f * base;
  return 10 * base;
}
function svgAreas(dados) {
  if (!dados.length) return '<p class="vazio">Sem despesas no período.</p>';
  const total = dados.reduce((s, d) => s + d[1], 0) || 1, maior = Math.max(...dados.map(d => d[1])) || 1;
  const linha = 34, rot = 210, larg = 330, alt = linha * dados.length + 8;
  let s = `<svg viewBox="0 0 700 ${alt}" class="grafico" role="img" aria-label="Gastos por área">`;
  dados.forEach(([area, v], i) => {
    const yc = 4 + i * linha + linha / 2, fim = rot + Math.max(3, larg * v / maior);
    s += `<text x="${rot - 12}" y="${yc + 4}" text-anchor="end" class="rot">${esc(area)}</text>
      <rect x="${rot}" y="${yc - 8}" width="${(fim - rot).toFixed(1)}" height="16" rx="3" fill="${i === 0 ? IMP.primaria : IMP.primaria_clara}"><title>${esc(area)}: ${brl(v)}</title></rect>
      <text x="${(fim + 10).toFixed(1)}" y="${yc + 4}" class="val">${brl(v)}<tspan class="pct"> · ${pct1(v, total)}</tspan></text>`;
  });
  return s + `<line x1="${rot}" y1="4" x2="${rot}" y2="${alt - 4}" class="eixo"/></svg>`;
}
function svgMensal(dados) {
  if (!dados.some(([, e, s]) => e || s)) return '<p class="vazio">Sem lançamentos no período.</p>';
  const W = 700, H = 260, esq = 70, topo = 12, base = 232;
  const maior = Math.max(...dados.map(([, e, s]) => Math.max(e, s))) || 1;
  const passo = passoEixo(maior), teto = passo * Math.max(1, Math.ceil(maior / passo));
  let s = `<svg viewBox="0 0 ${W} ${H}" class="grafico" role="img" aria-label="Entradas e saídas por mês">`;
  for (let k = 0; k <= Math.round(teto / passo); k++) {
    const y = base - (base - topo) * k * passo / teto;
    s += `<line x1="${esq}" y1="${y.toFixed(1)}" x2="${W}" y2="${y.toFixed(1)}" class="${k ? "grade" : "eixo"}"/>
      <text x="${esq - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" class="eixo-txt">${brlCurto(k * passo)}</text>`;
  }
  const grupo = (W - esq) / dados.length, barra = Math.min(16, grupo * 0.3);
  dados.forEach(([mes, e, sa], i) => {
    const xc = esq + grupo * i + grupo / 2;
    [[e, IMP.verde, "Entradas"], [sa, IMP.vermelho, "Saídas"]].forEach(([v, cor, nome], j) => {
      if (v <= 0) return;
      const y = base - (base - topo) * v / teto, x0 = j === 0 ? xc - barra - 1 : xc + 1;
      s += `<rect x="${x0.toFixed(1)}" y="${y.toFixed(1)}" width="${barra.toFixed(1)}" height="${(base - y).toFixed(1)}" fill="${cor}"><title>${mes} – ${nome}: ${brl(v)}</title></rect>`;
    });
    s += `<text x="${xc.toFixed(1)}" y="${base + 18}" text-anchor="middle" class="eixo-txt">${grupo >= 50 ? mes : mes.split("/")[0]}</text>`;
  });
  return s + "</svg>";
}

// ---------------------------------------------------------------- folha de impressão
function abrirImpressao(html, tipo) {
  $("imp-conteudo").innerHTML = html;
  $("imp-conteudo").className = tipo;                    // "rel" (A4) ou "cup" (cupom 80 mm)
  $("estilo-pagina").textContent = tipo === "cup" ? "@page { size: 80mm auto; margin: 3mm; }" : "@page { size: A4; margin: 14mm; }";
  $("impressao").hidden = false;
  document.body.classList.add("imprimindo");
  $("impressao").scrollTop = 0;
  $("imp-imprimir").focus();
}
function fecharImpressao() {
  $("impressao").hidden = true;
  document.body.classList.remove("imprimindo");
  $("imp-conteudo").innerHTML = "";
}
$("imp-imprimir").onclick = () => window.print();
$("imp-fechar").onclick = fecharImpressao;
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("impressao").hidden) fecharImpressao(); });

// ---------------------------------------------------------------- relatório
function gerarRelatorio(comparar = false) {
  const ev = eventoAtual();
  if (!ev) { aviso("Cadastre um evento primeiro: o relatório é sempre de um evento."); return; }
  let mes = filtroPainel.mes, ano = filtroPainel.ano;
  if (comparar) mes = ano = "";                          // o comparativo é sempre do evento inteiro
  const anterior = comparar ? eventoAnterior(ev.id) : null;
  if (comparar && !anterior) { aviso(`${ev.nome} é o evento mais antigo: não há um evento anterior para comparar.`); return; }

  const periodo = [mes ? MESES[mes - 1] : "", ano].filter(Boolean).join(" de ");
  const descricao = periodo ? `${ev.nome} (${periodo})` : ev.nome;
  const r = resumoEvento(ev.id, mes, ano);
  const areas = gastosPorArea(ev.id, mes, ano), totalGasto = areas.reduce((s, a) => s + a[1], 0);

  const notas = {};
  let secaoCmp = "";
  if (anterior) {
    const r2 = resumoEvento(anterior.id), outroNome = anterior.nome;
    for (const [k, bom] of [["entradas", true], ["saidas", false]]) {
      const [t, c] = diferencaTexto(r[k], r2[k], bom, true);
      notas[k] = [c ? `${t} vs ${outroNome}` : `igual a ${outroNome}`, c];
    }
    notas.saldo = [`${outroNome}: ${brl(r2.saldo)}`, ""];
    const linhaCmp = (nome, agora, antes, bom, pct = false, forte = false) => {
      const [t, c] = diferencaTexto(agora, antes, bom, false, pct), [b0, b1] = forte ? ["<b>", "</b>"] : ["", ""];
      return `<tr><td>${b0}${esc(nome)}${b1}</td><td class="n">${b0}${brl(agora)}${b1}</td><td class="n">${b0}${brl(antes)}${b1}</td><td class="n ${c || "igual"}">${b0}${t}${b1}</td></tr>`;
    };
    const pAgora = pagosPorSetor(ev.id), pAntes = pagosPorSetor(anterior.id);
    let linhas = linhaCmp("Entradas", r.entradas, r2.entradas, true, true) + linhaCmp("Saídas", r.saidas, r2.saidas, false, true);
    for (const [origem, nome] of SETORES) {
      const a = pAgora[origem] || 0, b = pAntes[origem] || 0;
      if (a || b) linhas += linhaCmp(nome, a, b, false);
    }
    linhas += linhaCmp("Saldo", r.saldo, r2.saldo, true, false, true);
    secaoCmp = `<section><h2>Comparação com o evento anterior</h2>
      <p class="sub">${esc(ev.nome)} x ${esc(outroNome)}, evento inteiro. Verde = melhor (entrou mais ou gastou menos); vermelho = pior.</p>
      <table><tr><th>Item</th><th class="n">${esc(ev.nome)}</th><th class="n">${esc(outroNome)}</th><th class="n">Diferença</th></tr>${linhas}</table></section>`;
  }

  const kpi = (rotulo, valor, cor, colorir = false, [nota, notaCls] = []) =>
    `<div class="kpi" style="--c:${cor}"><span>${rotulo}</span><b style="color:${colorir ? (valor >= 0 ? IMP.verde : IMP.vermelho) : IMP.texto}">${brl(valor)}</b>${nota ? `<small class="${notaCls || ""}">${esc(nota)}</small>` : ""}</div>`;
  const kpisSaldo = mes || ano
    ? kpi("Resultado do período", r.resultado, IMP.primaria, true, ["entradas − saídas no período"]) + kpi("Saldo do evento", r.saldo, IMP.primaria, true, ["desde o começo, sem recorte de data"])
    : kpi("Saldo do evento", r.saldo, IMP.primaria, true, notas.saldo);

  const linhasArea = areas.map(([a, v]) => `<tr><td>${esc(a)}</td><td class="n">${brl(v)}</td><td class="n">${pct1(v, totalGasto)}</td></tr>`).join("");
  const res = arred(r.entradas - r.saidas);
  const linhaEv = r.entradas || r.saidas
    ? `<tr><td>${esc(ev.nome)}</td><td class="n">${brl(r.entradas)}</td><td class="n">${brl(r.saidas)}</td><td class="n ${res >= 0 ? "pos" : "neg"}">${brl(res)}</td></tr>` : "";
  const totalPend = r.pend.reduce((s, p) => s + p[2], 0);
  const linhasPend = r.pend.map(([n, q, v]) => `<tr><td>${esc(n)}</td><td class="n">${q}</td><td class="n">${brl(v)}</td></tr>`).join("");
  const destaque = areas.length
    ? `<p class="sub">A maior despesa do período foi <b>${esc(areas[0][0])}</b>, com ${brl(areas[0][1])} (${pct1(areas[0][1], totalGasto)} do total gasto).</p>` : "<p class='sub'>&nbsp;</p>";

  abrirImpressao(`<div class="rel-folha">
    <header><img src="logo_island.png" alt="Island Pro Grappling"><div><h1>${CUPOM_ORG}</h1>
      <p>Relatório financeiro · Período: <b>${esc(descricao)}</b> · Emitido em ${fmtData(hojeIso())}</p></div></header>
    <div class="kpis">${kpi("Entradas", r.entradas, IMP.verde, false, notas.entradas)}${kpi("Saídas", r.saidas, IMP.vermelho, false, notas.saidas)}${kpisSaldo}</div>
    ${secaoCmp}
    <section><h2>Onde o dinheiro foi aplicado</h2>${destaque}${svgAreas(areas)}</section>
    <section><h2>Entradas x saídas</h2><p class="sub">${ano ? `Mês a mês em ${ano}` : "Últimos 12 meses"}</p>
      <p class="legenda"><i style="background:${IMP.verde}"></i>Entradas<i style="background:${IMP.vermelho}"></i>Saídas</p>${svgMensal(fluxoMensal(ev.id, ano))}</section>
    <section><h2>Detalhamento por área</h2><table><tr><th>Área</th><th class="n">Valor</th><th class="n">% do total</th></tr>
      ${linhasArea || "<tr><td colspan='3' class='vazio'>Sem despesas no período.</td></tr>"}
      <tr><td><b>Total</b></td><td class="n"><b>${brl(totalGasto)}</b></td><td class="n"><b>100%</b></td></tr></table></section>
    <section><h2>Resultado por evento</h2><table><tr><th>Evento</th><th class="n">Entradas</th><th class="n">Saídas</th><th class="n">Resultado</th></tr>
      ${linhaEv || "<tr><td colspan='4' class='vazio'>Nenhum lançamento ligado a eventos no período.</td></tr>"}</table></section>
    <section><h2>Ainda a pagar</h2><p class="sub">Compromissos já cadastrados que ainda não foram pagos (sem recorte de data).</p>
      <table><tr><th>Setor</th><th class="n">Pendentes</th><th class="n">Valor</th></tr>
      ${linhasPend || "<tr><td colspan='3' class='vazio'>Nada pendente: tudo o que foi cadastrado já está pago.</td></tr>"}
      ${r.pend.length ? `<tr><td><b>Total</b></td><td></td><td class="n"><b>${brl(totalPend)}</b></td></tr>` : ""}</table></section>
    <footer>${CUPOM_ORG} · Coordenação Financeira</footer></div>`, "rel");
}

// ---------------------------------------------------------------- "Ver tabelas" do Painel
function tabelasPainel(ev, mes, ano) {
  const ls = Banco.listar("lancamentos").filter(l => l.evento_id === ev.id && noPeriodo(l, mes, ano));
  const m = {};
  ls.forEach(l => { const k = l.tipo + "|" + l.categoria; m[k] = (m[k] || 0) + l.valor; });
  const cats = Object.entries(m).map(([k, v]) => [...k.split("|"), v])
    .sort((a, b) => a[0].localeCompare(b[0]) || b[2] - a[2]);
  const ent = somaTipo(ls, "entrada"), sai = somaTipo(ls, "saida"), res = arred(ent - sai);
  return `<div class="cartao"><div class="cab-cartao"><h3>Por categoria</h3></div>
      <table class="tabela"><thead><tr><th>Tipo</th><th>Categoria</th><th class="num">Valor</th></tr></thead><tbody>
      ${cats.map(([t, c, v]) => `<tr><td class="${t === "entrada" ? "txt-verde" : "txt-vermelho"}">${t === "entrada" ? "Entrada" : "Saída"}</td><td>${esc(c)}</td><td class="num">${brl(v)}</td></tr>`).join("")
        || '<tr><td colspan="3" class="mudo">Nenhum lançamento no período.</td></tr>'}</tbody></table></div>
    <div class="cartao"><div class="cab-cartao"><h3>Por evento</h3></div>
      <table class="tabela"><thead><tr><th>Evento</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Resultado</th></tr></thead><tbody>
      ${ent || sai ? `<tr><td>${esc(ev.nome)}</td><td class="num">${brl(ent)}</td><td class="num">${brl(sai)}</td><td class="num ${res >= 0 ? "txt-verde" : "txt-vermelho"}">${brl(res)}</td></tr>`
        : '<tr><td colspan="4" class="mudo">Nenhum lançamento no período.</td></tr>'}</tbody></table></div>`;
}

// ---------------------------------------------------------------- cupom do prêmio (impressora de 80 mm)
async function imprimirCupom(id) {
  const a = Banco.achar("absolutos", id);
  const pago = a.status === PAGO;
  if (!pago && !await confirmar("Prêmio ainda não pago",
    "Este prêmio ainda está pendente. Imprimir mesmo assim como ordem de pagamento (para autorizar o pagamento)?",
    "Imprimir", "bt acao-cupom")) return;
  const ev = Banco.achar("eventos", a.evento_id);
  const recebedor = a.recebedor || a.atleta;
  const valor = brl(a.valor).replace(/^R\$\s*/, "");
  const dataPgto = pago ? fmtData(a.data_pagamento) : "a pagar";
  const num = String(a.id).padStart(5, "0");
  const descricao = "ABSOLUTO" + (a.divisao ? ` – ${a.divisao.toUpperCase()}` : "");
  const rot = t => `<div class="rot">${t}</div>`;
  abrirImpressao(`<div class="cupom">
    <div class="logo"><img src="logo_island.png" alt="Island Pro Grappling"></div>
    <div class="org">${CUPOM_ORG}</div>
    ${[CUPOM_ENDERECO, CUPOM_CONTATO].filter(Boolean).map(x => `<div class="end">${esc(x)}</div>`).join("")}
    <div class="grossa"></div>
    ${pago ? "" : '<div class="ordem">ORDEM DE PAGAMENTO – NÃO PAGO</div>'}
    ${rot(`RECEBEDOR:&nbsp;&nbsp; <b>${esc(recebedor.toUpperCase())}</b>`)}
    ${a.cpf ? rot(`CPF: <b>${esc(a.cpf)}</b>`) : ""}${recebedor === a.atleta ? "" : rot(`ATLETA: ${esc(a.atleta)}`)}
    <div class="linha"><span class="rot">${esc(dataPgto)}</span><span class="num">Nº ${num} • ${esc(ev ? ev.nome : "")}</span></div>
    <div class="fina"></div>
    <div class="cab"><span>&nbsp;ITEM</span><span class="d">DESCRIÇÃO<br>QTD x UNIT</span><span class="r">VALOR</span></div>
    <div class="fina"></div>
    <div class="item"><span class="n">1</span><span>${esc(descricao)}</span><span></span></div>
    <div class="qtd"><span>1&nbsp;&nbsp;x&nbsp;&nbsp;&nbsp;${valor}</span><span class="r">${valor}</span></div>
    <div class="grossa"></div>
    <div class="linha b"><span>Total da Nota R$</span><span>${valor}</span></div>
    ${rot(`<b>FORMA DE PGTO:</b> ${esc((a.forma || "Pix").toUpperCase())}`)}
    ${a.chave_pix ? rot(`CHAVE PIX: ${esc(a.chave_pix)}`) : ""}
    <div class="dois b" style="margin-top:1mm"><span>DATA PGTO</span><span class="r" style="padding-right:8mm">R$ VALOR</span></div>
    <div class="dois"><span>${esc(dataPgto)}</span><span class="r" style="padding-right:8mm">${valor}</span></div>
    <div class="grossa"></div>
    <div class="total"><span>VALOR TOTAL DO PGTO:</span><span>${valor}</span></div>
    <div class="fina"></div>
    <div class="assin"><div class="traco"></div>ASSINATURA DO RECEBEDOR</div>
    <div class="grossa"></div>
    <div class="pago-por">PAGO POR: ${CUPOM_ORG.toUpperCase()}</div></div>
    <p class="dica">Toque em "Imprimir ou salvar em PDF" e escolha a impressora de cupom (80 mm) ou uma impressora comum.</p>`, "cup");
}
