//////////////////////////////////////////////////////
// NORMALIZAR TEXTO
// NOTA: carregar supabase com versão fixa no HTML:
// <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//////////////////////////////////////////////////////

function normalizar(texto) {
  return texto
    ?.toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

//////////////////////////////////////////////////////
// CACHE DO MÊS DE REFERÊNCIA ATIVO
//////////////////////////////////////////////////////

let _mesRefCache = undefined; // undefined = não carregado ainda; null = sem dados

async function obterMesRefAtivo() {
  if (_mesRefCache !== undefined) return _mesRefCache;
  const { data } = await supabase
    .from("compromissos")
    .select("mes_ref")
    .not("mes_ref", "is", null)
    .order("mes_ref", { ascending: false })
    .limit(1);
  _mesRefCache = data?.[0]?.mes_ref || null;
  return _mesRefCache;
}

// Lista os meses disponíveis sem depender do limite de linhas do Supabase
// (cada consulta devolve no máximo 1000 linhas; respostas antigas podiam esconder dezembro).
// Junta os meses dos compromissos com o mês mais recente das respostas, do mais novo para o mais antigo.
async function listarMesesRef() {
  const [{ data: comp }, { data: respMaisRecente }] = await Promise.all([
    supabase.from("compromissos").select("mes_ref").not("mes_ref", "is", null),
    supabase.from("disponibilidades").select("mes_ref").not("mes_ref", "is", null)
      .order("mes_ref", { ascending: false }).limit(1)
  ]);
  const meses = new Set([
    ...(comp || []).map(d => d.mes_ref),
    ...(respMaisRecente || []).map(d => d.mes_ref)
  ].filter(Boolean));
  return [...meses].sort().reverse();
}

function invalidarCacheMesRef() {
  _mesRefCache = undefined;
}

//////////////////////////////////////////////////////
// LOADING GLOBAL
//////////////////////////////////////////////////////

function mostrarLoading(containerId, mensagem) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = `
    <div class="loading-skeleton">
      <div class="loading-spinner"></div>
      <p class="loading-txt">${mensagem || "Carregando..."}</p>
    </div>
  `;
}

//////////////////////////////////////////////////////
// NAVEGAÇÃO
//////////////////////////////////////////////////////

let historico = JSON.parse(localStorage.getItem("historico")) || [];

function irPara(pagina) {
  historico.push(window.location.pathname);
  localStorage.setItem("historico", JSON.stringify(historico));
  window.location.href = pagina;
}

function voltarSistema() {
  let historico = JSON.parse(localStorage.getItem("historico")) || [];
  const ultima = historico.pop();
  localStorage.setItem("historico", JSON.stringify(historico));
  window.location.href = ultima || "index.html";
}

function voltarPagina() {
  voltarSistema();
}

//////////////////////////////////////////////////////
// IDENTIFICAÇÃO
//////////////////////////////////////////////////////

function continuar() {
  const nome = document.getElementById("nome")?.value;
  const ministerioSelecionado = document.querySelector('input[name="ministerio"]:checked');
  const tipoSelecionado = document.querySelector('input[name="tipo"]:checked');
  const instrumento = document.getElementById("instrumento")?.value;

  if (!nome || !ministerioSelecionado) {
    alert("Preencha seu nome e selecione o ministério.");
    return;
  }

  if (!tipoSelecionado) {
    alert("Selecione se você canta ou toca.");
    return;
  }

  if (tipoSelecionado.value === "toco" && !instrumento) {
    alert("Digite o instrumento que você toca.");
    return;
  }

  localStorage.setItem("nome", nome);
  localStorage.setItem("ministerio", ministerioSelecionado.value);
  localStorage.setItem("tipo", tipoSelecionado.value);
  localStorage.setItem("instrumento", instrumento || "");

  window.location.href = "disponibilidade.html";
}

//////////////////////////////////////////////////////
// CARREGAR DISPONIBILIDADES
//////////////////////////////////////////////////////

// obterMesRefAtivo() agora está no topo do arquivo com cache

async function carregarDisponibilidades() {

  const lista = document.getElementById("lista-disponibilidade");
  if (!lista) return;

  // Música Geral marca o que NÃO pode; Geral Eventos marca o que PODE
  const ministerioAtual = localStorage.getItem("ministerio") || "";
  lista.classList.toggle("modo-marca-pode", !ministerioAtual.includes("Música"));

  mostrarLoading("lista-disponibilidade", "Buscando compromissos...");

  // 🔥 busca apenas compromissos do mês ativo (usa cache)
  const mesRef = await obterMesRefAtivo();

  let query = supabase
  .from("compromissos")
  .select("*")
  .order("ordem_grupo", { ascending: true, nullsFirst: true })
  .order("ordem_item", { ascending: true, nullsFirst: true });
  if (mesRef) {
    query = query.eq("mes_ref", mesRef);
  }

  const { data, error } = await query;

  if (error) {
    console.error(error);
    lista.innerHTML = `<p style="color:#dc2626;text-align:center;padding:20px;">Erro ao carregar. Tente novamente.</p>`;
    return;
  }

  lista.innerHTML = "";

  let grupos = {};

  let ordemDisp = [];
  data.forEach(item => {
    if (!grupos[item.nome]) {
      grupos[item.nome] = [];
      ordemDisp.push(item.nome);
    }
    grupos[item.nome].push({ id: item.id, turno: item.turno });
  });

  const escHtmlPub = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MESES_ABREV = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];

  ordemDisp.forEach(nome => {

    const total = grupos[nome].length;

    const divGrupo = document.createElement("div");
    divGrupo.className = "grupo";
    divGrupo.innerHTML = `
      <div class="grupo-cab">
        <h3>${escHtmlPub(nome)}</h3>
        <span>${total} data${total === 1 ? "" : "s"}</span>
      </div>`;

    const container = document.createElement("div");
    container.className = "botoes";

    grupos[nome].forEach(item => {

      // "DIA 06/12 - DOM - MISSA SH DA PAZ 18H" → dia, mês, dia da semana e descrição
      const texto = String(item.turno || "");
      const m = texto.match(/(\d{1,2})\/(\d{1,2})/);
      const partes = texto.split(/\s+-\s+/).map(x => x.trim()).filter(Boolean);
      const dia = (partes.find(p => /^(DOM|SEG|TER|QUA|QUI|SEX|S[ÁA]B)\.?$/i.test(p)) || "").toUpperCase().replace(".", "");
      const desc = partes.filter(p => !/\d{1,2}\/\d{1,2}/.test(p) && p.toUpperCase() !== dia).join(" · ") || texto;
      const mesIdx = m ? parseInt(m[2], 10) - 1 : -1;
      const mes = mesIdx >= 0 && mesIdx < 12 ? MESES_ABREV[mesIdx] : "";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-disponibilidade";
      btn.setAttribute("aria-pressed", "false");
      btn.dataset.valor = `${nome} | ${item.turno}`;
      btn.dataset.compromissoId = item.id;
      btn.innerHTML = `
        ${m ? `<span class="d-data"><span class="dd">${m[1].padStart(2, "0")}</span><span class="mm">${mes}</span></span>` : ""}
        <span class="d-info">
          ${dia ? `<span class="d-dia">${escHtmlPub(dia)}</span>` : ""}
          <span class="d-desc">${escHtmlPub(desc)}</span>
        </span>
        <span class="d-sw"><span class="d-sw-txt"></span><span class="d-trk"></span></span>`;

      btn.onclick = () => {
        btn.classList.toggle("ativo");
        btn.setAttribute("aria-pressed", btn.classList.contains("ativo") ? "true" : "false");
      };

      container.appendChild(btn);
    });

    divGrupo.appendChild(container);
    lista.appendChild(divGrupo);
  });
}

async function enviarDisponibilidade(){

  const nome = localStorage.getItem("nome");
  const ministerio = localStorage.getItem("ministerio");

  if (!nome || !ministerio) {
    alert("Volte e preencha seus dados.");
    return;
  }

  const selecionados = document.querySelectorAll(".btn-disponibilidade.ativo");

  if (selecionados.length === 0) {
    alert("Selecione pelo menos uma opção.");
    return;
  }

  const botao = document.querySelector("button[onclick='enviarDisponibilidade()']");
  botao.disabled = true;
  botao.innerText = "Enviando...";

  // 🔥 descobre o mês de referência (usa cache — já foi buscado em carregarDisponibilidades)
  const mesRef = await obterMesRefAtivo();

  // 🔥 verifica envio anterior SOMENTE do mês de referência correto
  let buscaExistente = supabase
    .from("disponibilidades")
    .select("*")
    .eq("nome_pessoa", nome);

  if (mesRef) {
    buscaExistente = buscaExistente.eq("mes_ref", mesRef);
  } else {
    buscaExistente = buscaExistente.is("mes_ref", null);
  }

  const { data: existente, error: erroBusca } = await buscaExistente;

  if (erroBusca) {
    console.error(erroBusca);
    alert("Erro ao verificar disponibilidade.");
    botao.disabled = false;
    botao.innerText = "Enviar";
    return;
  }

  // 🔥 confirmação
  if (existente.length > 0) {
    const confirmar = await abrirPopupConfirmacao();

    if (!confirmar) {
      botao.disabled = false;
      botao.innerText = "Enviar";
      return;
    }
  }

 // 🔥 justificativa por data
let justificativas = null;

if (ministerio === "Música Geral") {
  const modoEdicao = localStorage.getItem("modo_edicao") === "true";
  const respostasAnteriores = JSON.parse(localStorage.getItem("respostas_anteriores") || "[]");

  let selecionadosParaJustificar = selecionados;

  if (modoEdicao && respostasAnteriores.length > 0) {
    const idsAnteriores = new Set(respostasAnteriores.map(r => r.compromisso_id).filter(Boolean));
    const eventoTurnoAnteriores = new Set(
      respostasAnteriores.filter(r => !r.compromisso_id).map(r => (r.evento||'').trim() + '|' + (r.turno||'').trim())
    );
    selecionadosParaJustificar = [...selecionados].filter(btn => {
      if (btn.dataset.compromissoId && idsAnteriores.has(btn.dataset.compromissoId)) return false;
      const chave = (btn.dataset.valor||'').split(' | ').map(s=>s.trim()).join('|');
      if (eventoTurnoAnteriores.has(chave)) return false;
      return true;
    });
  }

  if (selecionadosParaJustificar.length > 0) {
    justificativas = await abrirPopupJustificativa(selecionadosParaJustificar);
    if (!justificativas) {
      botao.disabled = false;
      botao.innerText = "Enviar";
      return;
    }
    const mapaJust = new Map();
    [...selecionadosParaJustificar].forEach((btn, i) => mapaJust.set(btn, justificativas[i]));
    justificativas = [...selecionados].map(btn => mapaJust.get(btn) || null);
  } else {
    justificativas = [...selecionados].map(() => null);
  }
} // 👈 ESSA CHAVE FALTAVA
  
  let dados = [];

  selecionados.forEach((btn, index) => {
    const partes = btn.dataset.valor.split("|");

    const tipo = localStorage.getItem("tipo");
    const instrumento = localStorage.getItem("instrumento");

    dados.push({
      nome_pessoa: nome,
      ministerio: ministerio,
      evento: partes[0].trim(),
      turno: partes[1].trim(),
      tipo: tipo,
      instrumento: instrumento,
      justificativa: justificativas ? justificativas[index] : null,
      mes_ref: mesRef || null,
      compromisso_id: btn.dataset.compromissoId || null
    });
  });

  // 🔥 remove respostas anteriores somente do mês de referência correto
  // (por nome + mês — sem depender do ministério gravado, senão respostas
  //  antigas com o ministério escrito diferente ficavam misturadas com as novas)
  let deleteQuery = supabase
    .from("disponibilidades")
    .delete()
    .eq("nome_pessoa", nome);

  if (mesRef) {
    deleteQuery = deleteQuery.eq("mes_ref", mesRef);
  } else {
    deleteQuery = deleteQuery.is("mes_ref", null);
  }

  const { error: deleteError } = await deleteQuery;

  if (deleteError) {
    console.error(deleteError);
    alert("Erro ao atualizar disponibilidade.");
    botao.disabled = false;
    botao.innerText = "Enviar";
    return;
  }

  // 🔥 insere novo
  const { error } = await supabase
    .from("disponibilidades")
    .insert(dados);

  if (error) {
    console.error(error);
    alert("Erro ao enviar.");
    botao.disabled = false;
    botao.innerText = "Enviar";
    return;
  }

  mostrarPopup();
}

//////////////////////////////////////////////////////
// COMPROMISSOS
//////////////////////////////////////////////////////

const ICONE_LAPIS = '<svg class="ico" viewBox="0 0 24 24"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
const ICONE_LIXEIRA = '<svg class="ico" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>';
const ICONE_MAIS = '<svg class="ico" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';

async function carregarCompromissos() {

  const mesSelecionado = document.getElementById("filtro-mes")?.value || "todos";

  const lista = document.getElementById("lista-compromissos");
  if (!lista) return;

  mostrarLoading("lista-compromissos", "Carregando compromissos...");

  let query = supabase.from("compromissos").select("*").order("ordem_grupo", { ascending: true, nullsFirst: true }).order("ordem_item", { ascending: true, nullsFirst: true });

  if (mesSelecionado !== "todos") {
    query = query.eq("mes_ref", mesSelecionado);
  }

  const { data, error } = await query;

  if (error) { console.error(error); return; }

  lista.innerHTML = "";

  // Agrupa preservando a ordem de aparição (ordem_grupo já foi aplicada pela query)
  let grupos = {};
  let ordemGrupos = [];
  data.forEach(item => {
    if (!grupos[item.nome]) {
      grupos[item.nome] = [];
      ordemGrupos.push(item.nome);
    }
    grupos[item.nome].push(item);
  });

  ordemGrupos.forEach(nome => {

    const divGrupo = document.createElement("div");
    divGrupo.className = "grupo";
    divGrupo.draggable = true;

    const tituloLinha = document.createElement("div");
    tituloLinha.className = "linha-grupo-titulo";

    const titulo = document.createElement("h3");
    titulo.innerText = nome;

    const acoesGrupo = document.createElement("div");
    acoesGrupo.className = "acoes-grupo";
    const nomeJs = nome.replace(/'/g, "\\'");
    acoesGrupo.innerHTML = `
      <button class="btn-editar-grupo" title="Renomear grupo" onclick="editarGrupo('${nomeJs}')">${ICONE_LAPIS}<span class="lbl">Renomear</span></button>
      <button class="btn-adicionar-item" title="Adicionar item ao grupo" onclick="adicionarItemGrupo('${nomeJs}')">${ICONE_MAIS}<span class="lbl">Adicionar</span></button>
      <button class="btn-excluir-grupo" title="Excluir grupo inteiro" onclick="excluirGrupoCompleto('${nomeJs}')">${ICONE_LIXEIRA}<span class="lbl">Excluir grupo</span></button>
    `;

    // Handle de arrastar grupo
    const grupoHandle = document.createElement("span");
    grupoHandle.className = "drag-handle-grupo";
    grupoHandle.title = "Arrastar para reordenar grupo";
    grupoHandle.textContent = "⠿";

    tituloLinha.insertBefore(grupoHandle, tituloLinha.firstChild);
    tituloLinha.appendChild(titulo);
    tituloLinha.appendChild(acoesGrupo);
    divGrupo.appendChild(tituloLinha);

    const container = document.createElement("div");
    container.className = "lista-itens";

    grupos[nome].forEach(item => {
      const div = document.createElement("div");
      div.className = "item-compromisso";
      div.dataset.id = item.id;
      div.dataset.turno = item.turno;
      div.innerHTML = `
        <label class="linha-compromisso">
          <input type="checkbox" value="${item.id}">
          <span class="texto-turno" id="texto-${item.id}">${item.turno}</span>
        </label>
        <div class="acoes-item">
          <button class="btn-editar-item" title="Editar" aria-label="Editar" onclick="editarCompromisso('${item.id}', '${item.turno.replace(/'/g, "\\'")}')">${ICONE_LAPIS}</button>
          <button class="btn-excluir-item" title="Excluir" aria-label="Excluir" onclick="excluirCompromissoUnico('${item.id}')">${ICONE_LIXEIRA}</button>
        </div>
      `;
      container.appendChild(div);
    });

    ativarDragDrop(container);

    divGrupo.appendChild(container);
    lista.appendChild(divGrupo);
  });

  ativarDragDropGrupos(lista);
}

async function editarGrupo(nomeAtual) {
  const novoNome = await dlgPerguntar("Renomear grupo:", nomeAtual);
  if (!novoNome || novoNome.trim() === nomeAtual) return;

  const { error } = await supabase
    .from("compromissos")
    .update({ nome: novoNome.trim() })
    .eq("nome", nomeAtual);

  if (error) { alert("Erro ao renomear grupo."); return; }
  carregarCompromissos();
}

async function adicionarItemGrupo(nomeGrupo) {
  const novoTurno = await dlgPerguntar(`Adicionar item ao grupo "${nomeGrupo}":`);
  if (!novoTurno || !novoTurno.trim()) return;

  const mesRef = document.getElementById("filtro-mes")?.value || obterMesAtual();

  const { error } = await supabase
    .from("compromissos")
    .insert({ nome: nomeGrupo, turno: novoTurno.trim(), mes_ref: mesRef });

  if (error) { alert("Erro ao adicionar item."); return; }
  invalidarCacheMesRef();
  carregarCompromissos();
  if (/^\d{4}-\d{2}$/.test(mesRef)) await avisarDatas(mesRef, [novoTurno.trim()]);
}

function obterMesAtual() {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
}

function popularFiltroMes(data) {
  const select = document.getElementById("filtro-mes");
  if (!select) return;
  const meses = [...new Set(data.map(d => d.mes_ref).filter(Boolean))].sort().reverse();
  const mesAtual = obterMesAtual();
  select.innerHTML = `<option value="todos">Todos os meses</option>`;
  meses.forEach(mes => {
    const [ano, m] = mes.split("-");
    const label = new Date(ano, m - 1).toLocaleString("pt-BR", { month: "long", year: "numeric" });
    const opt = document.createElement("option");
    opt.value = mes;
    opt.textContent = label.charAt(0).toUpperCase() + label.slice(1);
    if (mes === mesAtual) opt.selected = true;
    select.appendChild(opt);
  });
}

async function iniciarCompromissos() {
  const { data } = await supabase.from("compromissos").select("mes_ref");
  if (data) popularFiltroMes(data);
  construirGradeMeses();
  carregarCompromissos();
}

//////////////////////////////////////////////////////
// POPUP DE SELEÇÃO DE MÊS DE REFERÊNCIA
//////////////////////////////////////////////////////

let mesSelecionadoPopup = null;

const MESES_NOMES = [
  "Janeiro","Fevereiro","Março","Abril","Maio","Junho",
  "Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"
];

function construirGradeMeses() {
  const grade = document.getElementById("grade-meses-popup");
  if (!grade) return;

  grade.innerHTML = "";

  const agora = new Date();
  const anoAtual = agora.getFullYear();
  const mesAtual = agora.getMonth(); // 0-based
  const proximoMes = (mesAtual + 1) % 12;
  const anoProximo = mesAtual === 11 ? anoAtual + 1 : anoAtual;

  // Pré-seleciona o próximo mês
  mesSelecionadoPopup = `${String(anoProximo).padStart(4,"0")}-${String(proximoMes + 1).padStart(2,"0")}`;

  // Ano atual — sempre mostra os 12 meses
  const labelAno = document.createElement("div");
  labelAno.className = "ano-label";
  labelAno.textContent = anoAtual;
  grade.appendChild(labelAno);

  for (let m = 0; m < 12; m++) {
    const valor = `${anoAtual}-${String(m + 1).padStart(2, "0")}`;
    const btn = document.createElement("button");
    btn.className = "btn-mes" + (valor === mesSelecionadoPopup ? " selecionado" : "");
    btn.textContent = MESES_NOMES[m].substring(0, 3);
    btn.title = `${MESES_NOMES[m]} ${anoAtual}`;
    btn.dataset.valor = valor;
    btn.onclick = () => selecionarMesPopup(valor);
    grade.appendChild(btn);
  }

  // Em dezembro, mostra também janeiro do ano seguinte
  if (mesAtual === 11) {
    const labelAnoSeg = document.createElement("div");
    labelAnoSeg.className = "ano-label";
    labelAnoSeg.textContent = anoAtual + 1;
    grade.appendChild(labelAnoSeg);

    const valor = `${anoAtual + 1}-01`;
    const btn = document.createElement("button");
    btn.className = "btn-mes" + (valor === mesSelecionadoPopup ? " selecionado" : "");
    btn.textContent = "Jan";
    btn.title = `Janeiro ${anoAtual + 1}`;
    btn.dataset.valor = valor;
    btn.onclick = () => selecionarMesPopup(valor);
    grade.appendChild(btn);
  }
}

function selecionarMesPopup(valor) {
  mesSelecionadoPopup = valor;
  document.querySelectorAll(".btn-mes").forEach(b => {
    b.classList.toggle("selecionado", b.dataset.valor === valor);
  });
}

function abrirPopupMes() {
  const texto = document.getElementById("entrada")?.value?.trim();
  if (!texto) {
    alert("Digite os compromissos antes de cadastrar.");
    return;
  }
  // Reconstrói a grade com mês atual sempre atualizado
  construirGradeMeses();
  document.getElementById("popup-mes-ref").classList.add("aberto");
}

function fecharPopupMes() {
  document.getElementById("popup-mes-ref").classList.remove("aberto");
}

async function confirmarPopupMes() {
  if (!mesSelecionadoPopup) {
    alert("Selecione um mês.");
    return;
  }
  fecharPopupMes();
  await cadastrarTudo(mesSelecionadoPopup);
}

//////////////////////////////////////////////////////
// EDITAR COMPROMISSO INDIVIDUAL
//////////////////////////////////////////////////////

async function editarCompromisso(id, textoAtual) {
  const novoTexto = await dlgPerguntar("Editar compromisso:", textoAtual);
  if (!novoTexto || novoTexto.trim() === textoAtual.trim()) return;

  const { error } = await supabase
    .from("compromissos")
    .update({ turno: novoTexto.trim() })
    .eq("id", id);

  if (error) {
    console.error(error);
    alert("Erro ao editar.");
    return;
  }

  carregarCompromissos();
}

//////////////////////////////////////////////////////
// EXCLUIR COMPROMISSO INDIVIDUAL
//////////////////////////////////////////////////////

async function excluirCompromissoUnico(id) {
  const confirmar = await dlgConfirmar("Excluir este compromisso?");
  if (!confirmar) return;

  const { error } = await supabase
    .from("compromissos")
    .delete()
    .eq("id", id);

  if (error) {
    console.error(error);
    alert("Erro ao excluir.");
    return;
  }

  carregarCompromissos();
}

//////////////////////////////////////////////////////
// EXCLUIR GRUPO COMPLETO
//////////////////////////////////////////////////////

async function excluirGrupoCompleto(nomeGrupo) {
  const confirmar = await dlgConfirmar(`Excluir o grupo "${nomeGrupo}" e todos os seus itens?`);
  if (!confirmar) return;

  const mesSelecionado = document.getElementById("filtro-mes")?.value || "todos";

  let query = supabase.from("compromissos").delete().eq("nome", nomeGrupo);
  if (mesSelecionado !== "todos") {
    query = query.eq("mes_ref", mesSelecionado);
  }

  const { error } = await query;

  if (error) {
    console.error(error);
    alert("Erro ao excluir grupo.");
    return;
  }

  invalidarCacheMesRef();
  carregarCompromissos();
}

//////////////////////////////////////////////////////
// DRAG & DROP — REORDENAR ITENS (desativado)
//////////////////////////////////////////////////////

function ativarDragDrop(container) {
  // Drag de itens individuais removido — apenas grupos são reordenáveis.
}

//////////////////////////////////////////////////////
// DRAG & DROP — REORDENAR GRUPOS
//////////////////////////////////////////////////////

function ativarDragDropGrupos(lista) {
  let dragGrupo = null;

  lista.addEventListener("dragstart", e => {
    const grupo = e.target.closest(".grupo");
    if (!e.target.closest(".drag-handle-grupo")) return;
    dragGrupo = grupo;
    setTimeout(() => {
      grupo.classList.add("dragging-grupo");
      // Desativa pointer-events nos filhos para o dragover enxergar o .grupo corretamente
      grupo.querySelectorAll("*").forEach(el => el.style.pointerEvents = "none");
    }, 0);
    e.dataTransfer.effectAllowed = "move";
  });

  lista.addEventListener("dragend", e => {
    if (dragGrupo) {
      dragGrupo.classList.remove("dragging-grupo");
      // Restaura pointer-events
      dragGrupo.querySelectorAll("*").forEach(el => el.style.pointerEvents = "");
    }
    lista.querySelectorAll(".grupo").forEach(g => g.classList.remove("drag-over-grupo"));
    if (dragGrupo) salvarOrdemGrupos(lista);
    dragGrupo = null;
  });

  lista.addEventListener("dragover", e => {
    if (!dragGrupo) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const alvo = e.target.closest(".grupo");
    if (!alvo || alvo === dragGrupo) return;
    lista.querySelectorAll(".grupo").forEach(g => g.classList.remove("drag-over-grupo"));
    alvo.classList.add("drag-over-grupo");
    const rect = alvo.getBoundingClientRect();
    const meio = rect.top + rect.height / 2;
    if (e.clientY < meio) {
      lista.insertBefore(dragGrupo, alvo);
    } else {
      lista.insertBefore(dragGrupo, alvo.nextSibling);
    }
  });

  // Touch support para grupos
  let touchGrupo = null;

  lista.addEventListener("touchstart", e => {
    if (!e.target.closest(".drag-handle-grupo")) return;
    touchGrupo = e.target.closest(".grupo");
    if (!touchGrupo) return;
    touchGrupo.classList.add("dragging-grupo");
    e.preventDefault();
    e.stopPropagation();
  }, { passive: false });

  lista.addEventListener("touchmove", e => {
    if (!touchGrupo) return;
    e.preventDefault();
    e.stopPropagation();
    const touch = e.touches[0];
    const alvo = document.elementFromPoint(touch.clientX, touch.clientY)?.closest(".grupo");
    if (!alvo || alvo === touchGrupo) return;
    lista.querySelectorAll(".grupo").forEach(g => g.classList.remove("drag-over-grupo"));
    alvo.classList.add("drag-over-grupo");
    const rect = alvo.getBoundingClientRect();
    const meio = rect.top + rect.height / 2;
    if (touch.clientY < meio) {
      lista.insertBefore(touchGrupo, alvo);
    } else {
      lista.insertBefore(touchGrupo, alvo.nextSibling);
    }
  }, { passive: false });

  lista.addEventListener("touchend", e => {
    if (!touchGrupo) return;
    touchGrupo.classList.remove("dragging-grupo");
    lista.querySelectorAll(".grupo").forEach(g => g.classList.remove("drag-over-grupo"));
    salvarOrdemGrupos(lista);
    touchGrupo = null;
  });
}

async function salvarOrdemGrupos(lista) {
  const grupos = [...lista.querySelectorAll(".grupo")];
  if (grupos.length < 2) return;

  // Para cada grupo, atualiza ordem_grupo de todos os seus itens
  const updates = [];
  grupos.forEach((divGrupo, ordemGrupo) => {
    const itens = [...divGrupo.querySelectorAll(".item-compromisso")];
    itens.forEach((el, ordemItem) => {
      updates.push({ id: el.dataset.id, ordem_grupo: ordemGrupo, ordem_item: ordemItem });
    });
  });

  // Atualiza em paralelo
  await Promise.all(
    updates.map(u =>
      supabase.from("compromissos").update({ ordem_grupo: u.ordem_grupo, ordem_item: u.ordem_item }).eq("id", u.id)
    )
  );
}



//////////////////////////////////////////////////////
// EXCLUIR SELECIONADOS
//////////////////////////////////////////////////////

async function excluirSelecionados() {
  const checkboxes = document.querySelectorAll("#lista-compromissos input[type='checkbox']:checked");

  if (checkboxes.length === 0) {
    alert("Selecione pelo menos um compromisso.");
    return;
  }

  const confirmar = await dlgConfirmar(`Excluir ${checkboxes.length} compromisso(s) selecionado(s)?`);
  if (!confirmar) return;

  const ids = Array.from(checkboxes).map(cb => cb.value);

  const { error } = await supabase
    .from("compromissos")
    .delete()
    .in("id", ids);

  if (error) {
    console.error(error);
    alert("Erro ao excluir selecionados.");
    return;
  }

  carregarCompromissos();
}

//////////////////////////////////////////////////////
// LIMPAR TUDO
//////////////////////////////////////////////////////

async function limparTudo() {
  const confirmar = await dlgConfirmar("Tem certeza que deseja apagar TODOS os compromissos? Essa ação não pode ser desfeita.");
  if (!confirmar) return;

  const { error } = await supabase
    .from("compromissos")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");

  if (error) {
    console.error(error);
    alert("Erro ao limpar compromissos.");
    return;
  }

  invalidarCacheMesRef();
  carregarCompromissos();
}

//////////////////////////////////////////////////////
// CADASTRAR COMPROMISSOS
//////////////////////////////////////////////////////

async function cadastrarTudo(mesRef) {

  const texto = document.getElementById("entrada").value;

  if (!texto.trim()) {
    alert("Digite os compromissos.");
    return;
  }

  if (!mesRef) {
    alert("Selecione o mês de referência.");
    return;
  }

  const linhas = texto.split("\n").filter(l => l.trim() !== "");

  let grupoAtual = "OUTROS COMPROMISSOS";
  let dados = [];

  linhas.forEach(linha => {
    if (linha.startsWith("#")) {
      grupoAtual = linha.replace("#", "").trim().toUpperCase();
    } else {
      dados.push({ nome: grupoAtual, turno: linha, mes_ref: mesRef });
    }
  });

  // o mês já tinha compromissos? então o aviso é o de "novo compromisso"
  const { count } = await supabase.from("compromissos").select("id", { count: "exact", head: true }).eq("mes_ref", mesRef);

  const { error } = await supabase.from("compromissos").insert(dados);

  if (error) { console.error(error); alert("Erro ao cadastrar."); return; }

  invalidarCacheMesRef();
  document.getElementById("entrada").value = "";
  carregarCompromissos();
  await avisarDatas(mesRef, count ? dados.map(d => d.turno) : null);
}

// manda mg_datas (ou mg_novo_compromisso) para MEMBROS ATIVOS (o servidor confere e não repete no mesmo mês)
async function avisarDatas(mesRef, novos) {
  const chamar = async (confirmar) => {
    const { data } = await supabase.auth.getSession();
    const r = await fetch("/api/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + (data.session ? data.session.access_token : "") },
      body: JSON.stringify({ acao: "aviso_datas", mes_ref: mesRef, confirmar, novos })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || "Erro " + r.status);
    return j;
  };
  try {
    const previa = await chamar(false);
    if (!previa.pode) return alert("Compromissos salvos. WhatsApp não enviado: " + previa.motivo);
    if (!await dlgConfirmar(`Compromissos salvos.\n\nEnviar agora o aviso ${novos ? "de novo compromisso" : "das datas"} para ${previa.total} pessoa(s) no WhatsApp?`)) return;
    const r = await chamar(true);
    alert(!r.pode ? r.motivo : r.restam ? "Envio em andamento. O restante sai em alguns minutos." : `Aviso enviado para ${r.enviadas} de ${r.total}.`);
  } catch (e) {
    alert("Compromissos salvos, mas o WhatsApp falhou: " + e.message);
  }
}

//////////////////////////////////////////////////////
// RESET DO MÊS
//////////////////////////////////////////////////////

async function resetarMes() {
  const mesSelecionado = document.getElementById("filtro-mes")?.value;

  if (!mesSelecionado || mesSelecionado === "todos") {
    alert("Selecione um mês específico para resetar.");
    return;
  }

  const [ano, m] = mesSelecionado.split("-");
  const label = new Date(ano, m - 1).toLocaleString("pt-BR", { month: "long", year: "numeric" });

  const confirmar = await dlgConfirmar(
    `Isso vai apagar TODOS os compromissos e disponibilidades de ${label}.\n\nTem certeza?`
  );
  if (!confirmar) return;

  const { error: e1 } = await supabase
    .from("compromissos")
    .delete()
    .eq("mes_ref", mesSelecionado);

  if (e1) { alert("Erro ao apagar compromissos."); return; }

  // Apaga disponibilidades do mês de referência selecionado
  const { error: e2 } = await supabase
    .from("disponibilidades")
    .delete()
    .eq("mes_ref", mesSelecionado);

  if (e2) { alert("Compromissos apagados, mas erro ao apagar disponibilidades."); }
  else { alert(`Mês de ${label} resetado com sucesso!`); }

  invalidarCacheMesRef();
  carregarCompromissos();
}

//////////////////////////////////////////////////////
// TOGGLE INSTRUMENTO
//////////////////////////////////////////////////////

function toggleInstrumento() {
  const selecionado = document.querySelector('input[name="tipo"]:checked');
  const campo = document.getElementById("campo-instrumento");

  if (selecionado && selecionado.value === "toco") {
    campo.style.display = "block";
  } else {
    campo.style.display = "none";
  }
}
//////////////////////////////////////////////////////
// LOGOUT
//////////////////////////////////////////////////////

async function fazerLogout() {
  await supabase.auth.signOut();
  window.location.href = "login.html";
}

//////////////////////////////////////////////////////
// LOGIN
//////////////////////////////////////////////////////

// Logins da coordenação: nome@musicageral.com (domínio só para login, sem caixa de e-mail).
// Aceita digitar só o nome: "junior" → "junior@musicageral.com".
const DOMINIO_LOGIN = "musicageral.com";
function normalizarLogin(valor) {
  let v = String(valor || "").trim().toLowerCase();
  if (!v) return "";
  if (!v.includes("@")) {
    v = v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9._-]/g, "");
    v = v + "@" + DOMINIO_LOGIN;
  }
  return v;
}

async function fazerLogin() {

  const email = normalizarLogin(document.getElementById("email")?.value);
  const senha = document.getElementById("senha")?.value;

  if (!email || !senha) {
    alert("Preencha usuário e senha.");
    return;
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password: senha
  });

  if (error) {
    await dlgAvisar("Usuário ou senha inválidos.");
    return;
  }

  window.location.href = (sessionStorage.getItem('voltar_whatsapp') ? 'whatsapp.html' : 'dashboard.html');
}

// Enter no login
document.addEventListener("DOMContentLoaded", () => {
  const senhaInput = document.getElementById("senha");
  if (senhaInput) {
    senhaInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") fazerLogin();
    });
  }
  const emailInput = document.getElementById("email");
  if (emailInput) {
    emailInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") fazerLogin();
    });
  }
});
//////////////////////////////////////////////////////
// RESPOSTAS (VISUALIZAÇÃO)
//////////////////////////////////////////////////////

let respostasGlobais = [];

let compromissosGlobais = [];

async function carregarRespostas() {

  const container = document.getElementById("lista-respostas");
  if (container) mostrarLoading("lista-respostas", "Carregando disponibilidades...");

  // 🔥 busca compromissos e mês ativo em paralelo
  const mesRef = await obterMesRefAtivo();

  let compQuery = supabase.from("compromissos").select("*");
  if (mesRef) compQuery = compQuery.eq("mes_ref", mesRef);

  let dispQuery = supabase.from("disponibilidades").select("*");
  if (mesRef) {
    dispQuery = dispQuery.eq("mes_ref", mesRef);
  } else {
    dispQuery = dispQuery.is("mes_ref", null);
  }

  // 🔥 busca simultânea — economiza 1 round-trip completo
  let comps, data;
  try {
    const [resComps, resDisp] = await Promise.all([compQuery, dispQuery]);
    comps = resComps.data;
    data  = resDisp.data;
    if (resDisp.error) throw resDisp.error;
  } catch (err) {
    console.error(err);
    if (container) container.innerHTML = `<p style="color:#dc2626;text-align:center;padding:20px;">Erro ao carregar. Tente novamente.</p>`;
    return;
  }

  compromissosGlobais = comps || [];
  respostasGlobais = data || [];

  popularFiltroEventos(compromissosGlobais);
  renderizarRespostas(data);
}

// 🔥 usa os dados já buscados em carregarRespostas — sem nova query ao banco
function popularFiltroEventos(compromissos) {

  const select = document.getElementById("filtroEvento");
  if (!select) return;

  const eventosUnicos = [...new Set((compromissos || []).map(item => item.nome))].sort();

  select.innerHTML = `<option value="todos">Todos</option>`;

  eventosUnicos.forEach(evento => {
    const option = document.createElement("option");
    option.value = evento;
    option.textContent = evento;
    select.appendChild(option);
  });
}

function aplicarBusca() {

  const nomeBusca = normalizar(document.getElementById("buscaNome")?.value || "");
  const filtroMinisterio = document.getElementById("filtroMinisterio")?.value || "todos";
  const filtroEvento = document.getElementById("filtroEvento")?.value || "todos";
  const filtroTipo = document.getElementById("filtroTipo")?.value || "todos";

  // 1. Filtra respostas normais
  let filtrado = respostasGlobais.filter(r => {
    const nomeOk = !nomeBusca || normalizar(r.nome_pessoa).includes(nomeBusca);
    const ministerioOk = filtroMinisterio === "todos" || r.ministerio === filtroMinisterio;
    // Filtro de tipo: canta ou instrumental (toca / toca_canta)
    let tipoOk = true;
    if (filtroTipo === "canta") {
      tipoOk = r.tipo === "canta";
    } else if (filtroTipo === "instrumental") {
      tipoOk = r.tipo === "toca" || r.tipo === "toca_canta";
    }
    return nomeOk && ministerioOk && tipoOk;
  });

  // Nota: membros de Música Geral sem NENHUMA resposta NÃO são incluídos.
  // Se não responderam, não sabemos a disponibilidade deles.

  renderizarRespostas(filtrado);
}

async function renderizarRespostas(respostasFiltradas) {

  const container = document.getElementById("lista-respostas");

  // Fade out antes de renderizar
  container.style.transition = "opacity 0.2s ease";
  container.style.opacity = "0";
  await new Promise(r => setTimeout(r, 200));
  if (!container) return;

  container.innerHTML = "";

  const compromissos = compromissosGlobais;

  let respostas;
  if (respostasFiltradas !== undefined) {
    respostas = respostasFiltradas;
  } else {
    const { data } = await supabase.from("disponibilidades").select("*");
    respostas = data;
  }

  // 🔥 lista de pessoas únicas
  // Só inclui quem tem registro real — membros de Música Geral sem resposta
  // NÃO aparecem (não responderam = não sabemos se podem ou não)
  const pessoas = [...new Set(
    respostas
      .filter(r => !r._semResposta) // exclui registros sintéticos
      .map(r => r.nome_pessoa)
  )];

  let agrupado = {};

  // 🔥 pega o filtro de evento atual para limitar os grupos exibidos
  const filtroEvento = document.getElementById("filtroEvento")?.value || "todos";
  const compromissosFiltrados = filtroEvento === "todos"
    ? compromissos
    : compromissos.filter(comp => comp.nome === filtroEvento);

  compromissosFiltrados.forEach(comp => {
    const chave = `${comp.nome}|||${comp.turno}`;
    agrupado[chave] = [];
  });

  pessoas.forEach(pessoa => {

    const dadosPessoa = respostas.filter(r => r.nome_pessoa === pessoa);
    // Registro sintético (_semResposta) ou dados reais
    const sintetico = respostas.find(r => r.nome_pessoa === pessoa && r._semResposta);
    const membroBase = sintetico || (window._membrosMusica || []).find(m => m.nome.trim().toLowerCase() === pessoa.trim().toLowerCase());
    const ministerio = dadosPessoa.find(r => !r._semResposta)?.ministerio || membroBase?.ministerio;
    const tipoBase = dadosPessoa.find(r => !r._semResposta)?.tipo || membroBase?.tipo;
    const instrBase = dadosPessoa.find(r => !r._semResposta)?.instrumento || membroBase?.instrumento;

    // Registros especiais: "não posso em nenhuma data" / "posso em todas as datas".
    // Eles não têm evento/turno reais, então nunca batem com nenhum compromisso —
    // por isso precisam ser tratados à parte, ou a pessoa acaba aparecendo (ou
    // sumindo) em TODOS os compromissos por engano.
    const temNenhumaData = dadosPessoa.some(r => r.nenhuma_data === true || r.evento === "__NENHUMA_DATA__");
    const temTodasDatas  = dadosPessoa.some(r => r.todas_datas  === true || r.evento === "__TODAS_DATAS__");

    compromissosFiltrados.forEach(comp => {

      const chave = `${comp.nome}|||${comp.turno}`;

      // Compara por compromisso_id (estável mesmo se o nome/turno do evento
      // for editado depois). Só cai para comparação de texto (normalizada,
      // sem acento/maiúsculas/espaços) em registros antigos sem compromisso_id.
      const marcou = dadosPessoa.find(r => {
        if (r.compromisso_id && comp.id) {
          return r.compromisso_id === comp.id;
        }
        return normalizar(r.evento) === normalizar(comp.nome) &&
               normalizar(r.turno) === normalizar(comp.turno);
      });

      if (ministerio === "Música Geral") {
        // 👉 marcou = NÃO pode → aparece quem NÃO marcou (inclui quem não tem nenhuma resposta)
        // "Não posso em nenhuma data" = marcou tudo → nunca aparece.
        // "Posso em todas as datas" = não marcou nada → aparece sempre.
        const disponivel = temNenhumaData ? false : (temTodasDatas ? true : !marcou);
        if (disponivel) {
          // Coleta IDs de todas as respostas desta pessoa neste evento/turno para exclusão precisa
          const idsResposta = dadosPessoa.map(r => r.id).filter(Boolean);
          agrupado[chave].push({
            nome: pessoa,
            ministerio: ministerio,
            tipo: tipoBase,
            instrumento: instrBase,
            ids: idsResposta,
            mesRef: dadosPessoa[0]?.mes_ref || null,
            compromissoId: comp.id || null
          });
        }
      } else {
        // 👉 marcou = PODE
        // "Posso em todas as datas" = disponível em tudo mesmo sem registro por evento.
        // "Não posso em nenhuma data" = nunca aparece.
        const disponivel = temNenhumaData ? false : (temTodasDatas ? true : !!marcou);
        if (disponivel) {
          const idsResposta = dadosPessoa.map(r => r.id).filter(Boolean);
          agrupado[chave].push({
            nome: pessoa,
            ministerio: dadosPessoa[0]?.ministerio,
            tipo: dadosPessoa[0]?.tipo,
            instrumento: dadosPessoa[0]?.instrumento,
            ids: idsResposta,
            mesRef: dadosPessoa[0]?.mes_ref || null,
            compromissoId: comp.id || null
          });
        }
      }

    });

  });

  // 🔥 renderização — painel por categoria, uma linha por compromisso
  const esc = t => String(t == null ? "" : t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const porCategoria = {};
  const ordemCat = [];
  Object.keys(agrupado).forEach(chave => {
    const [evento, turno] = chave.split("|||");
    if (!porCategoria[evento]) { porCategoria[evento] = []; ordemCat.push(evento); }
    porCategoria[evento].push({ turno, pessoas: agrupado[chave] });
  });

  // resumo no topo
  const totalComp = Object.keys(agrupado).length;
  const totalPessoas = pessoas.length;
  const resumo = document.createElement("div");
  resumo.className = "disp-resumo";
  resumo.innerHTML = `
    <div class="disp-kpi"><span class="disp-kpi-num">${totalComp}</span><span class="disp-kpi-txt">compromissos</span></div>
    <div class="disp-kpi"><span class="disp-kpi-num">${totalPessoas}</span><span class="disp-kpi-txt">pessoas responderam</span></div>
    <div class="disp-legenda">
      <span><i class="disp-dot mg"></i>Música Geral</span>
      <span><i class="disp-dot ge"></i>Geral Eventos</span>
    </div>`;
  container.appendChild(resumo);

  ordemCat.forEach(evento => {
    const datas = porCategoria[evento];
    const painel = document.createElement("section");
    painel.className = "disp-painel";

    const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
    const cards = datas.map(({ turno, pessoas: listaOriginal }) => {
      // nomes em ordem alfabética
      const lista = listaOriginal.slice().sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));

      // "DIA 01/11 - DOM - MISSA SH DA PAZ 18H" → dia, mês, dia da semana e descrição
      const texto = String(turno || "");
      const m = texto.match(/(\d{1,2})\/(\d{1,2})/);
      const partes = texto.split(/\s+-\s+/).map(x => x.trim()).filter(Boolean);
      const dia = (partes.find(p => /^(DOM|SEG|TER|QUA|QUI|SEX|S[ÁA]B)\.?$/i.test(p)) || "").toUpperCase().replace(".", "");
      const desc = partes.filter(p => !/\d{1,2}\/\d{1,2}/.test(p) && p.toUpperCase() !== dia).join(" · ") || texto;
      const mesIdx = m ? parseInt(m[2], 10) - 1 : -1;
      const mes = mesIdx >= 0 && mesIdx < 12 ? MESES[mesIdx] : "";

      // Divide em Vocal e Instrumental ("toca e canta" entra nos dois)
      const vocal = lista.filter(p => p.tipo === "canta" || p.tipo === "toca_canta" || !p.tipo);
      const instr = lista.filter(p => p.tipo === "toca" || p.tipo === "toca_canta");

      const bolinha = p => `<i class="disp-dot ${p.ministerio === "Música Geral" ? "mg" : "ge"}"></i>`;
      const titulo = p => `${esc(p.nome)} — ${esc(p.ministerio || "")}`;

      const linhaVocal = p => `
        <li title="${titulo(p)}">
          ${bolinha(p)}
          <span class="n">${esc(p.nome)}</span>
          ${p.tipo === "toca_canta" ? `<span class="tag">também toca</span>` : ""}
        </li>`;

      const linhaInstr = p => {
        const papel = p.instrumento || (p.tipo === "toca_canta" ? "Toca e canta" : "Toca");
        return `
        <li title="${titulo(p)} · ${esc(papel)}">
          ${bolinha(p)}
          <span class="quem">
            <span class="n">${esc(p.nome)}</span>
            <span class="papel">${esc(papel)}</span>
          </span>
        </li>`;
      };

      const bloco = (rotulo, arr, classe, linhaFn) => `
        <div class="disp-sec ${classe}">
          <div class="disp-sec-tit"><span>${rotulo}</span><b>${arr.length}</b></div>
          <ul class="disp-nomes">${arr.length ? arr.map(linhaFn).join("") : `<li class="vazio">Ninguém</li>`}</ul>
        </div>`;

      const n = lista.length;
      const chipVocal = p => `
        <span class="dl-chip" title="${titulo(p)}">
          ${bolinha(p)}<span class="dl-nome">${esc(p.nome)}</span>${p.tipo === "toca_canta" ? `<small class="dl-extra">também toca</small>` : ""}
        </span>`;
      const chipInstr = p => {
        const papel = p.instrumento || (p.tipo === "toca_canta" ? "Toca e canta" : "Toca");
        return `
        <span class="dl-chip" title="${titulo(p)} · ${esc(papel)}">
          ${bolinha(p)}<span class="dl-nome">${esc(p.nome)}</span><small class="dl-extra">${esc(papel)}</small>
        </span>`;
      };
      const colunas = (arr, fn) => arr.length
        ? `<div class="dl-chips">${arr.map(fn).join("")}</div>`
        : `<div class="dl-chips"><span class="dl-vazio">Ninguém</span></div>`;

      return `
        <article class="dl-linha${n ? "" : " sem"}">
          <div class="dl-data">
            ${m ? `<div class="dl-dia-box"><span class="dd">${m[1].padStart(2, "0")}</span><span class="mm">${mes}</span></div>` : ""}
            <div class="dl-info">
              ${dia ? `<span class="dia">${esc(dia)}</span>` : ""}
              <span class="desc">${esc(desc)}</span>
              <span class="dl-qtd">${n} disponíve${n === 1 ? "l" : "is"}</span>
            </div>
          </div>
          <div class="dl-col">
            <span class="dl-rot">Vocal <b>${vocal.length}</b></span>
            ${colunas(vocal, chipVocal)}
          </div>
          <div class="dl-col instr">
            <span class="dl-rot">Instrumental <b>${instr.length}</b></span>
            ${colunas(instr, chipInstr)}
          </div>
        </article>`;
    }).join("");

    painel.innerHTML = `
      <header class="disp-cat"><h3>${esc(evento)}</h3><span>${datas.length} data${datas.length === 1 ? "" : "s"}</span></header>
      <div class="dl-lista">
        <div class="dl-cab"><span>Data</span><span>Vocal</span><span>Instrumental</span></div>
        ${cards}
      </div>`;
    container.appendChild(painel);
  });

  // Fade in após renderizar
  requestAnimationFrame(() => {
    container.style.opacity = "1";
  });
}
//////////////////////////////////////////////////////
// EXCLUIR DISPONIBILIDADES
//////////////////////////////////////////////////////

async function excluirSelecionadosDisp() {
  const selecionados = document.querySelectorAll(".item-pessoa.selecionado");

  if (selecionados.length === 0) {
    alert("Clique em uma ou mais pessoas para selecioná-las antes de excluir.");
    return;
  }

  // Coleta nome, evento e turno direto do dataset de cada item
  const itens = Array.from(selecionados).map(el => ({
    nome: el.dataset.nome,
    ministerio: el.dataset.ministerio,
    evento: el.dataset.evento,
    turno: el.dataset.turno,
    tipo: el.dataset.tipo || null,
    instrumento: el.dataset.instrumento || null,
    mesRef: el.dataset.mesRef || null,
    compromissoId: el.dataset.compromissoId || null
  }));

  const descricao = itens.map(i => `${i.nome} — ${i.evento} - ${i.turno}`).join("\n");
  const confirmar = await dlgConfirmar(`Excluir ${itens.length} resposta(s)?\n\n${descricao}`);
  if (!confirmar) return;

  // Para cada item, verifica o ministério
  for (const it of itens) {
    if (it.ministerio === "Música Geral") {
      // Música Geral: aparece quem NÃO marcou → inserir marcação para remover do card
      await supabase.from("disponibilidades").insert({
        nome_pessoa: it.nome,
        ministerio: it.ministerio,
        evento: it.evento,
        turno: it.turno,
        tipo: it.tipo || null,
        instrumento: it.instrumento || null,
        mes_ref: it.mesRef || null,
        compromisso_id: it.compromissoId || null
      });
    } else {
      // Geral Eventos: aparece quem MARCOU → deletar a marcação
      await supabase.from("disponibilidades")
        .delete()
        .eq("nome_pessoa", it.nome)
        .eq("evento", it.evento)
        .eq("turno", it.turno);
    }
  }

  // Usa carregarRespostasComMes se disponível (página disponibilidades.html), senão carregarRespostas
  if (typeof carregarRespostasComMes === 'function') {
    await carregarRespostasComMes();
  } else {
    await carregarRespostas();
  }
  if (typeof _statusCarregado !== 'undefined') _statusCarregado = false;
}

async function resetarTodasDisponibilidades() {
  const confirmar = await dlgConfirmar("⚠️ Isso vai apagar TODAS as disponibilidades de todos os membros.\n\nTem certeza?");
  if (!confirmar) return;

  const { error } = await supabase
    .from("disponibilidades")
    .delete()
    .neq("id", "00000000-0000-0000-0000-000000000000");

  if (error) { alert("Erro ao resetar."); return; }

  // Recarrega os dados e reseta o modal de status
  await carregarRespostas();
  if (typeof _statusCarregado !== 'undefined') _statusCarregado = false;
}

function mostrarPopup() {
  document.getElementById("popup-sucesso").style.display = "flex";
}

function fecharPopup() {
  window.location.href = "identificacao.html";
}
//////////////////////////////////////////////////////
// POPUP DE CONFIRMAÇÃO
//////////////////////////////////////////////////////

let resolverConfirmacao;

function abrirPopupConfirmacao() {
  document.getElementById("popup-confirmacao").style.display = "flex";

  return new Promise((resolve) => {
    resolverConfirmacao = resolve;
  });
}

function confirmarAtualizacao() {
  document.getElementById("popup-confirmacao").style.display = "none";
  resolverConfirmacao(true);
}

function cancelarAtualizacao() {
  document.getElementById("popup-confirmacao").style.display = "none";
  resolverConfirmacao(false);
}

//////////////////////////////////////////////////////
// POPUP JUSTIFICATIVA POR DATA
//////////////////////////////////////////////////////

let resolverJustificativa;

function abrirPopupJustificativa(selecionados) {
  const container = document.getElementById("lista-justificativas");
  container.innerHTML = "";

  selecionados.forEach((btn) => {
    const partes = btn.dataset.valor.split("|");

    const wrapper = document.createElement("div");
    wrapper.className = "justificativa-item";

    const label = document.createElement("p");
    label.innerText = `${partes[0]} - ${partes[1]}`;

    const input = document.createElement("textarea");
    input.placeholder = "Digite o motivo...";

    wrapper.appendChild(label);
    wrapper.appendChild(input);
    container.appendChild(wrapper);
  });

  document.getElementById("popup-justificativa").style.display = "flex";

  return new Promise((resolve) => {
    resolverJustificativa = resolve;
  });
}

function confirmarJustificativa() {
  const inputs = document.querySelectorAll("#lista-justificativas textarea");

  let justificativas = [];

  for (let input of inputs) {
    if (!input.value) {
      alert("Preencha todas as justificativas.");
      return;
    }

    justificativas.push(input.value);
  }

  document.getElementById("popup-justificativa").style.display = "none";
  resolverJustificativa(justificativas);
}
function cancelarJustificativa() {
  document.getElementById("popup-justificativa").style.display = "none";
  resolverJustificativa(null);
}
async function atualizarBotaoRespostas() {

  const botao = document.getElementById("btn-respostas");
  if (!botao) return;

  const { data, error } = await supabase
    .from('configuracoes')
    .select('respostas_ativas')
    .eq('id', 2)
    .single();

  if (error) {
    console.error(error);
    return;
  }

  const ativas = !!data.respostas_ativas;
  botao.classList.toggle("on", ativas);
  botao.classList.toggle("off", !ativas);
  botao.setAttribute("aria-pressed", ativas ? "true" : "false");
  botao.querySelector(".sw-txt").textContent = ativas ? "Respostas abertas" : "Respostas encerradas";

}

async function toggleRespostas() {

  const { data, error } = await supabase
    .from('configuracoes')
    .select('respostas_ativas')
    .eq('id', 2)
    .single();

  if (error) {
    console.error(error);
    return;
  }

  const novoValor = !data.respostas_ativas;

  const { error: updateError } = await supabase
    .from('configuracoes')
    .update({
      respostas_ativas: novoValor
    })
    .eq('id', 2);

  if (updateError) {
    console.error(updateError);
    return;
  }

  atualizarBotaoRespostas();

}
async function verificarStatusRespostas() {

  const { data, error } = await supabase
    .from('configuracoes')
    .select('respostas_ativas')
    .eq('id', 2)
    .single();

  if (error) {
    console.error(error);
    return;
  }

  if (!data.respostas_ativas) {

    document.body.innerHTML = `
      <div style="
        min-height:100vh;
        display:flex;
        justify-content:center;
        align-items:center;
        flex-direction:column;
        font-family:'Plus Jakarta Sans',sans-serif;
        text-align:center;
        padding:40px 24px;
        background:linear-gradient(135deg,#f3f4f6 0%,#f9fafb 100%);
      ">
        <link href='https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap' rel='stylesheet'>
        <div style="
          background:white;
          border-radius:24px;
          padding:48px 36px;
          max-width:380px;
          width:100%;
          box-shadow:0 8px 32px rgba(27,69,128,0.12);
        ">
          <div style="font-size:56px;margin-bottom:20px;line-height:1;">🔒</div>
          <h2 style="
            color:#14162b;
            font-size:22px;
            font-weight:800;
            margin:0 0 12px;
            letter-spacing:0.5px;
          ">Período Encerrado</h2>
          <p style="
            color:#6b7280;
            font-size:14px;
            line-height:1.7;
            margin:0 0 28px;
          ">
            O prazo para envio de disponibilidades<br>foi encerrado pela coordenação.<br><br>
            Aguarde a abertura do próximo período.
          </p>
          <a href="index.html" style="
            display:inline-block;
            padding:14px 32px;
            background:#4b5d3a;
            color:white;
            border-radius:12px;
            font-size:14px;
            font-weight:700;
            text-decoration:none;
          ">🏠 Voltar ao Início</a>
        </div>
      </div>
    `;

  }

}
//////////////////////////////////////////////////////
// PUSH NOTIFICATIONS — REGISTRO
//////////////////////////////////////////////////////

const VAPID_PUBLIC_KEY = "BKnGI5N-ffsOf4AGZR8Z-8cXwdIFdcdW-b93YG9K87XZe9sfbk3x5e3F13-JXRCsx7uvkXMv4CduUkChN5U-Lrw";

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)));
}

// Liga o aparelho já registrado ao usuário logado (usado nos avisos de tarefas)
async function vincularPushAoUsuario() {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    const { data: sessao } = await supabase.auth.getSession();
    if (!sessao?.session) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await supabase.from('push_tokens')
      .update({ usuario_id: sessao.session.user.id })
      .eq('token', JSON.stringify(sub));
  } catch (e) {
    console.error('Erro ao vincular push ao usuário:', e);
  }
}

async function registrarPush(membroId) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    const permissao = await Notification.requestPermission();
    if (permissao !== 'granted') return false;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
      });
    }

    const tokenStr = JSON.stringify(sub);

    // Upsert vinculando ao membro
    const payload = { token: tokenStr };
    if (membroId) payload.membro_id = membroId;
    // Se houver usuário da coordenação logado, liga o aparelho a ele (avisos de tarefas)
    const { data: sessaoPush } = await supabase.auth.getSession();
    if (sessaoPush?.session) payload.usuario_id = sessaoPush.session.user.id;

    const { error } = await supabase
      .from('push_tokens')
      .upsert(payload, { onConflict: 'token' });

    if (error) console.error('Erro ao salvar token push:', error);
    return true;
  } catch (e) {
    console.error('Erro ao registrar push:', e);
    return false;
  }
}

//////////////////////////////////////////////////////
// PUSH NOTIFICATIONS — ENVIO (admin)
//////////////////////////////////////////////////////

// membroIds: array de UUIDs para filtrar — se vazio, envia para todos
async function enviarPushTodos(titulo, corpo, membroIds) {
  const { data: sessao } = await supabase.auth.getSession();
  if (!sessao?.session) return;

  const body = { titulo, corpo };

  // Se passou lista de membros, busca apenas os tokens deles
  if (membroIds && membroIds.length > 0) {
    const { data: tokens } = await supabase
      .from('push_tokens')
      .select('id')
      .in('membro_id', membroIds);
    body.apenas_tokens = (tokens || []).map(t => t.id);
    if (body.apenas_tokens.length === 0) return { enviados: 0, falhas: 0 };
  } else {
    // aviso geral não vai para o app do WhatsApp
    const { data: todos } = await supabase.from('push_tokens').select('*');
    if (todos && todos.some(t => t.app === 'whatsapp')) body.apenas_tokens = todos.filter(t => t.app !== 'whatsapp').map(t => t.id);
  }

  const res = await fetch(
    'https://yasvanzqhvvpighfzttv.supabase.co/functions/v1/send-push',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${sessao.session.access_token}`
      },
      body: JSON.stringify(body)
    }
  );
  const result = await res.json();
  console.log('Push enviado:', result);
  return result;
}
