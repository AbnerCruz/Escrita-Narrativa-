(() => {
  "use strict";

  const STORAGE_KEY = "sn_state_v1";
  const HISTORY_LIMIT = 60;

  let DADOS = null;          // { categorias: [{id, nome, itens:[100 strings]}] }
  let state = null;          // persisted state (decks, config, current, history)

  const el = (id) => document.getElementById(id);

  // ---------- Persistência ----------
  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(STORAGE_KEY); } catch (e) {}
    if (raw) {
      try { return JSON.parse(raw); } catch (e) {}
    }
    return { decks: {}, config: { enabled: null }, current: null, history: [] };
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) { console.warn("Não foi possível salvar o estado local.", e); }
  }

  // ---------- Baralho sem reposição ----------
  function shuffledIndices(n) {
    const arr = Array.from({ length: n }, (_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function drawFromDeck(catId, size) {
    if (!state.decks[catId] || state.decks[catId].length === 0) {
      state.decks[catId] = shuffledIndices(size);
    }
    return state.decks[catId].pop();
  }

  // ---------- Config de categorias ativas ----------
  function enabledCategoryIds() {
    if (!state.config.enabled) {
      return DADOS.categorias.map(c => c.id);
    }
    return state.config.enabled;
  }

  // ---------- Sorteio ----------
  function sortearTudo() {
    const ids = enabledCategoryIds();
    const current = {};
    ids.forEach(id => {
      const cat = DADOS.categorias.find(c => c.id === id);
      const idx = drawFromDeck(id, cat.itens.length);
      current[id] = idx;
    });
    state.current = { data: new Date().toISOString(), itens: current };
    pushHistory(state.current);
    saveState();
    renderCards();
    showToast("Prompt sorteado!");
  }

  function rerollCategoria(catId) {
    const cat = DADOS.categorias.find(c => c.id === catId);
    const idx = drawFromDeck(catId, cat.itens.length);
    if (!state.current) state.current = { data: new Date().toISOString(), itens: {} };
    state.current.itens[catId] = idx;
    saveState();
    renderCards();
  }

  function pushHistory(entry) {
    state.history.unshift(entry);
    if (state.history.length > HISTORY_LIMIT) state.history.length = HISTORY_LIMIT;
  }

  // ---------- Render ----------
  function catNome(id) {
    const c = DADOS.categorias.find(c => c.id === id);
    return c ? c.nome : id;
  }
  function catTexto(id, idx) {
    const c = DADOS.categorias.find(c => c.id === id);
    return c && c.itens[idx] !== undefined ? c.itens[idx] : "—";
  }
  function catDescricao(id) {
    const c = DADOS.categorias.find(c => c.id === id);
    return c && c.descricao ? c.descricao : "";
  }

  function renderCards() {
    const grid = el("cardsGrid");
    grid.innerHTML = "";
    const ids = enabledCategoryIds();
    const itens = state.current ? state.current.itens : {};

    ids.forEach(id => {
      const has = itens[id] !== undefined;
      const card = document.createElement("div");
      card.className = "card" + (has ? "" : " empty");
      card.innerHTML = `
        <div class="card-label">${catNome(id)}</div>
        <div class="card-value">${has ? catTexto(id, itens[id]) : "Toque em «Sortear»"}</div>
        <button class="card-info" title="O que é isso?">ⓘ</button>
        ${has ? '<button class="card-reroll" title="Sortear de novo">↻</button>' : ""}
      `;
      card.querySelector(".card-info").addEventListener("click", (ev) => {
        ev.stopPropagation();
        abrirInfo(id, has ? itens[id] : null);
      });
      if (has) {
        card.querySelector(".card-reroll").addEventListener("click", (ev) => {
          ev.stopPropagation();
          rerollCategoria(id);
        });
        card.addEventListener("click", () => rerollCategoria(id));
      }
      grid.appendChild(card);
    });
  }

  function renderDateLine() {
    const now = new Date();
    const fmt = now.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
    el("dateLine").textContent = fmt.charAt(0).toUpperCase() + fmt.slice(1);
  }

  // ---------- Prompt para IA generativa ----------
  function gerarPromptIA() {
    if (!state.current) { showToast("Sorteie um prompt primeiro."); return; }
    const linhas = Object.keys(state.current.itens)
      .map(id => `- ${catNome(id)} (${catDescricao(id)}): ${catTexto(id, state.current.itens[id])}`)
      .join("\n");

    const texto = `Você vai me ajudar a entender como usar os elementos narrativos abaixo, que sorteei para praticar escrita criativa.

Escreva um EXEMPLO ULTRA SIMPLIFICADO — um mini-resumo de no máximo 150 palavras, em linguagem simples e direta, tipo "esboço de ideia" — mostrando como esses elementos poderiam se combinar numa história curta. Não escreva a história final nem em prosa elaborada: o objetivo é só me mostrar visualmente como cada elemento pode encaixar, pra eu ter um ponto de partida antes de escrever com minhas próprias palavras.

Elementos sorteados:
${linhas}

Formato da resposta: um parágrafo simples de exemplo + uma lista curta de 1 linha por elemento explicando onde ele apareceu no exemplo.`;

    el("promptIATexto").value = texto;
    el("modalPromptIA").classList.remove("hidden");
  }

  // ---------- Modal de explicação ----------
  function abrirInfo(catId, idx) {
    el("infoTitulo").textContent = catNome(catId);
    el("infoDescricao").textContent = catDescricao(catId);
    const box = el("infoItemBox");
    if (idx !== null && idx !== undefined) {
      box.innerHTML = `<div class="info-item-label">Elemento sorteado</div><div>${catTexto(catId, idx)} — use esta palavra como inspiração dentro do que a categoria representa (acima), sem regra fixa de como aplicá-la.</div>`;
      box.classList.remove("hidden");
    } else {
      box.innerHTML = `<div class="info-item-label">Nenhum elemento sorteado ainda</div><div>Toque em «Sortear o prompt de hoje» para ver o que sai aqui.</div>`;
    }
    el("modalInfo").classList.remove("hidden");
  }

  // ---------- Config modal ----------
  function abrirConfig() {
    const list = el("configList");
    list.innerHTML = "";
    const enabled = new Set(enabledCategoryIds());
    DADOS.categorias.forEach(cat => {
      const row = document.createElement("label");
      row.className = "config-item";
      row.innerHTML = `<input type="checkbox" data-id="${cat.id}" ${enabled.has(cat.id) ? "checked" : ""}> ${cat.nome}`;
      list.appendChild(row);
    });
    el("modalConfig").classList.remove("hidden");
  }

  function salvarConfig() {
    const checks = el("configList").querySelectorAll("input[type=checkbox]");
    const chosen = [];
    checks.forEach(c => { if (c.checked) chosen.push(c.dataset.id); });
    state.config.enabled = chosen.length ? chosen : null;
    saveState();
    renderCards();
    el("modalConfig").classList.add("hidden");
  }

  // ---------- Histórico ----------
  function abrirHistorico() {
    const list = el("historicoList");
    list.innerHTML = "";
    if (!state.history.length) {
      list.innerHTML = '<div class="historico-empty">Nenhum sorteio registrado ainda.</div>';
    } else {
      state.history.forEach(entry => {
        const d = new Date(entry.data);
        const div = document.createElement("div");
        div.className = "historico-entry";
        const linhas = Object.keys(entry.itens).map(id => `${catNome(id)}: ${catTexto(id, entry.itens[id])}`).join(" · ");
        div.innerHTML = `<div class="h-date">${d.toLocaleDateString("pt-BR")} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div><div>${linhas}</div>`;
        list.appendChild(div);
      });
    }
    el("modalHistorico").classList.remove("hidden");
  }

  // ---------- Exportar ----------
  function exportarTexto() {
    if (!state.current) { showToast("Sorteie um prompt primeiro."); return; }
    const linhas = Object.keys(state.current.itens).map(id => `${catNome(id)}: ${catTexto(id, state.current.itens[id])}`);
    const texto = `Prompt de escrita — ${new Date(state.current.data).toLocaleDateString("pt-BR")}\n\n${linhas.join("\n")}`;
    if (navigator.share) {
      navigator.share({ text: texto }).catch(() => copiarParaClipboard(texto));
    } else {
      copiarParaClipboard(texto);
    }
  }

  function copiarParaClipboard(texto) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(texto).then(() => showToast("Copiado para a área de transferência."));
    } else {
      const ta = document.createElement("textarea");
      ta.value = texto;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      showToast("Copiado para a área de transferência.");
    }
  }

  // ---------- Toast ----------
  let toastTimeout = null;
  function showToast(msg) {
    const t = el("toast");
    t.textContent = msg;
    t.classList.remove("hidden");
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => t.classList.add("hidden"), 2200);
  }

  // ---------- Timer ----------
  let timerInterval = null;
  let timerRemaining = 600;

  function formatTimer(s) {
    const m = Math.floor(s / 60).toString().padStart(2, "0");
    const sec = Math.floor(s % 60).toString().padStart(2, "0");
    return `${m}:${sec}`;
  }

  function timerTick() {
    timerRemaining--;
    el("timerDisplay").textContent = formatTimer(Math.max(timerRemaining, 0));
    if (timerRemaining <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      showToast("Tempo esgotado!");
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    }
  }

  function toggleTimerBox() {
    el("timerBox").classList.toggle("hidden");
  }

  function startTimer() {
    if (timerInterval) return;
    timerInterval = setInterval(timerTick, 1000);
  }

  function resetTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    timerRemaining = parseInt(el("timerSelect").value, 10);
    el("timerDisplay").textContent = formatTimer(timerRemaining);
  }

  // ---------- Bind ----------
  function bindEvents() {
    el("btnSortearTudo").addEventListener("click", sortearTudo);
    el("btnConfig").addEventListener("click", abrirConfig);
    el("btnConfigFechar").addEventListener("click", salvarConfig);
    el("btnConfigTodas").addEventListener("click", () => {
      el("configList").querySelectorAll("input[type=checkbox]").forEach(c => c.checked = true);
    });
    el("btnHistorico").addEventListener("click", abrirHistorico);
    el("btnHistoricoFechar").addEventListener("click", () => el("modalHistorico").classList.add("hidden"));
    el("btnInfoFechar").addEventListener("click", () => el("modalInfo").classList.add("hidden"));
    el("btnExportar").addEventListener("click", exportarTexto);
    el("btnPromptIA").addEventListener("click", gerarPromptIA);
    el("btnPromptIACopiar").addEventListener("click", () => copiarParaClipboard(el("promptIATexto").value));
    el("btnPromptIAFechar").addEventListener("click", () => el("modalPromptIA").classList.add("hidden"));
    el("btnTimer").addEventListener("click", toggleTimerBox);
    el("btnTimerStart").addEventListener("click", startTimer);
    el("btnTimerReset").addEventListener("click", resetTimer);
    el("timerSelect").addEventListener("change", resetTimer);

    [el("modalConfig"), el("modalHistorico"), el("modalInfo"), el("modalPromptIA")].forEach(modal => {
      modal.addEventListener("click", (ev) => { if (ev.target === modal) modal.classList.add("hidden"); });
    });
  }

  // ---------- Init ----------
  async function init() {
    renderDateLine();
    bindEvents();
    resetTimer();
    try {
      const res = await fetch("dados.json");
      DADOS = await res.json();
    } catch (e) {
      showToast("Erro ao carregar dados.json.");
      return;
    }
    state = loadState();
    renderCards();

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
