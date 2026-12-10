const firebaseConfig = {}; const USE_EMULATOR = false;

import { initializeApp } from "./demo-firebase.js";
import {
  getAuth, connectAuthEmulator,
  onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, signOut, sendPasswordResetEmail,
} from "./demo-firebase.js";
import {
  getFirestore, connectFirestoreEmulator,
  doc, getDoc, collection, query, where, orderBy, limit, onSnapshot, getCountFromServer,
  addDoc, serverTimestamp, updateDoc, deleteDoc, setDoc, arrayUnion, arrayRemove,
} from "./demo-firebase.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

if (USE_EMULATOR) {
  connectAuthEmulator(auth, "http://localhost:9099");
  connectFirestoreEmulator(db, "localhost", 8080);
}

const FAMILY_ID_KEY = "cp_family_id";
let unsubscribeAlerts = null;
let unsubscribeFamily = null;

const el = {
  loginScreen: document.getElementById("login-screen"),
  familyScreen: document.getElementById("family-screen"),
  dashboardScreen: document.getElementById("dashboard-screen"),
  loginForm: document.getElementById("login-form"),
  loginError: document.getElementById("login-error"),
  email: document.getElementById("email"),
  password: document.getElementById("password"),
  signupBtn: document.getElementById("signup-btn"),
  familyForm: document.getElementById("family-form"),
  familyIdInput: document.getElementById("family-id-input"),
  familyError: document.getElementById("family-error"),
  alertsList: document.getElementById("alerts-list"),
  alertsEmpty: document.getElementById("alerts-empty"),
  alertsCount: document.getElementById("alerts-count"),
  moreBtn: document.getElementById("more-btn"),
  sortRecent: document.getElementById("sort-recent"),
  sortSeverity: document.getElementById("sort-severity"),
  fPeriod: document.getElementById("f-period"),
  fChild: document.getElementById("f-child"),
  fFlag: document.getElementById("f-flag"),
  fApp: document.getElementById("f-app"),
  fText: document.getElementById("f-text"),
  clearFiltersBtn: document.getElementById("clear-filters-btn"),
  exportCsvBtn: document.getElementById("export-csv-btn"),
  sTotal: document.getElementById("s-total"),
  sGraves: document.getElementById("s-graves"),
  sHoje: document.getElementById("s-hoje"),
  sUltimo: document.getElementById("s-ultimo"),
  chartDays: document.getElementById("chart-days"),
  topFlags: document.getElementById("top-flags"),
  topApps: document.getElementById("top-apps"),
  topChildren: document.getElementById("top-children"),
  currentProvider: document.getElementById("current-provider"),
  roboStatus: document.getElementById("robo-status"),
  requestsBox: document.getElementById("requests-box"),
  requestsList: document.getElementById("requests-list"),
  devicesList: document.getElementById("devices-list"),
  devicesEmpty: document.getElementById("devices-empty"),
  nEmail: document.getElementById("n-email"),
  nGrave: document.getElementById("n-grave"),
  nOffline: document.getElementById("n-offline"),
  nResumo: document.getElementById("n-resumo"),
  nSaveBtn: document.getElementById("n-save-btn"),
  nStatus: document.getElementById("n-status"),
  providerSelect: document.getElementById("provider-select"),
  apiKeyInput: document.getElementById("api-key-input"),
  apiKeyRow: document.getElementById("api-key-row"),
  saveSettingsBtn: document.getElementById("save-settings-btn"),
  settingsStatus: document.getElementById("settings-status"),
  signOutBtn: document.getElementById("sign-out-btn"),
  switchFamilyBtn: document.getElementById("switch-family-btn"),
  userEmailLabel: document.getElementById("user-email-label"),
  sitesList: document.getElementById("sites-list"),
  sitesEmpty: document.getElementById("sites-empty"),
  sitesCount: document.getElementById("sites-count"),
  sitesFiltro: document.getElementById("sites-filtro"),
  bPerigosos: document.getElementById("b-perigosos"),
  bImproprios: document.getElementById("b-improprios"),
  bStatus: document.getElementById("b-status"),
};

function showScreen(name) {
  el.loginScreen.classList.toggle("hidden", name !== "login");
  el.familyScreen.classList.toggle("hidden", name !== "family");
  el.dashboardScreen.classList.toggle("hidden", name !== "dashboard");
}

// ---------- Autenticacao ----------

el.loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  el.loginError.textContent = "";
  try {
    await signInWithEmailAndPassword(auth, el.email.value, el.password.value);
  } catch (err) {
    el.loginError.textContent = traduzErroAuth(err.code);
  }
});

el.signupBtn.addEventListener("click", async () => {
  el.loginError.textContent = "";
  try {
    await createUserWithEmailAndPassword(auth, el.email.value, el.password.value);
  } catch (err) {
    el.loginError.textContent = traduzErroAuth(err.code);
  }
});

document.getElementById("forgot-btn").addEventListener("click", async () => {
  el.loginError.textContent = "";
  const email = el.email.value.trim();
  if (!email) { el.loginError.textContent = "Digite seu e-mail acima e clique de novo."; return; }
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (err) {
    if (err.code === "auth/invalid-email") { el.loginError.textContent = "E-mail invalido"; return; }
  }
  // mesma resposta exista ou nao a conta (nao revela quais e-mails tem cadastro)
  el.loginError.textContent = "Se este e-mail tiver conta, chega um link para criar senha nova (veja o spam).";
});

el.signOutBtn.addEventListener("click", () => signOut(auth));

el.switchFamilyBtn.addEventListener("click", () => {
  localStorage.removeItem(FAMILY_ID_KEY);
  teardownFamilySubscriptions();
  showScreen("family");
});

function traduzErroAuth(code) {
  const mapa = {
    "auth/invalid-credential": "E-mail ou senha invalidos",
    "auth/email-already-in-use": "Este e-mail ja tem conta — faca login em vez de criar",
    "auth/weak-password": "Senha muito curta (minimo 6 caracteres)",
    "auth/invalid-email": "E-mail invalido",
  };
  return mapa[code] ?? "Erro ao autenticar. Tente novamente.";
}

// ---------- Selecao da familia ----------

el.familyForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  el.familyError.textContent = "";
  const familyId = el.familyIdInput.value.trim();
  if (!familyId) return;

  try {
    // Confirma que o pai realmente pertence a essa familia antes de salvar
    // (as Firestore Rules bloqueiam a leitura caso contrario).
    const snap = await getDoc(doc(db, "families", familyId));
    if (!snap.exists()) {
      el.familyError.textContent = "Familia nao encontrada ou sem permissao de acesso.";
      return;
    }
    localStorage.setItem(FAMILY_ID_KEY, familyId);
    startFamilySubscriptions(familyId);
  } catch {
    el.familyError.textContent = "Sem permissao para acessar essa familia com este login.";
  }
});

// ---------- Dashboard ----------

// Gravidade de cada tipo de alerta (5 = mais grave). Tipos novos vindos da IA paga caem em 2.
const GRAVIDADE = {
  risco_autolesao: 5,
  risco_encontro: 4,
  conteudo_sexual: 4,
  site_perigoso: 4,
  site_adulto: 3,
  risco_dados_pessoais: 3,
};
const GRAVE_MIN = 4;
const NOMES_FLAG = {
  risco_autolesao: "Autolesão",
  risco_encontro: "Encontro presencial",
  conteudo_sexual: "Conteúdo sexual",
  site_adulto: "Site adulto",
  site_perigoso: "Site perigoso",
  risco_dados_pessoais: "Dados pessoais",
};
const NOMES_PROVEDOR = {
  local_gratis: "Local (grátis)",
  openai: "OpenAI",
  gemini: "Google Gemini",
  anthropic: "Anthropic (Claude)",
  verificacao_sites: "Verificação de sites",
};
const MAX_ALERTAS = 2000;
const PAGINA = 50;

const gravidade = (a) => GRAVIDADE[a.flag] ?? 2;
const nomeFlag = (f) => NOMES_FLAG[f] ?? (f || "sem tipo");

let todosAlertas = [];   // tudo o que veio do Firestore no periodo
let filtrados = [];      // depois dos filtros da tela
let ordem = "recent";
let mostrando = PAGINA;
let familiaAtual = null;
let pedidoEnviadoEm = 0;

// --- filtros ---
[el.fChild, el.fFlag, el.fApp].forEach((s) => s.addEventListener("change", aplicarFiltros));
el.fText.addEventListener("input", debounce(aplicarFiltros, 200));
el.fPeriod.addEventListener("change", () => familiaAtual && assinarAlertas(familiaAtual));
el.clearFiltersBtn.addEventListener("click", () => {
  el.fChild.value = el.fFlag.value = el.fApp.value = el.fText.value = "";
  aplicarFiltros();
});
el.sortRecent.addEventListener("click", () => mudarOrdem("recent"));
el.sortSeverity.addEventListener("click", () => mudarOrdem("severity"));
el.moreBtn.addEventListener("click", () => { mostrando += PAGINA; renderLista(); });
el.exportCsvBtn.addEventListener("click", exportarCsv);

function mudarOrdem(o) {
  ordem = o;
  el.sortRecent.classList.toggle("active", o === "recent");
  el.sortSeverity.classList.toggle("active", o === "severity");
  aplicarFiltros();
}

function aplicarFiltros() {
  const child = el.fChild.value, flag = el.fFlag.value, appF = el.fApp.value;
  const texto = el.fText.value.trim().toLowerCase();
  filtrados = todosAlertas.filter((a) =>
    (!child || a.childId === child) &&
    (!flag || a.flag === flag) &&
    (!appF || a.sourceApp === appF) &&
    (!texto || `${a.capturedText ?? ""} ${a.motivo ?? ""} ${a.sourceApp ?? ""}`.toLowerCase().includes(texto))
  );
  filtrados.sort(ordem === "severity"
    ? (x, y) => gravidade(y) - gravidade(x) || (y.createdAt ?? "").localeCompare(x.createdAt ?? "")
    : (x, y) => (y.createdAt ?? "").localeCompare(x.createdAt ?? ""));
  mostrando = PAGINA;
  renderResumo();
  renderLista();
  renderInicio();
}

function preencherOpcoes(select, valores, rotulo = (v) => v) {
  const atual = select.value;
  select.innerHTML = `<option value="">Todos</option>` +
    [...valores].sort().map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(rotulo(v))}</option>`).join("");
  select.value = valores.has(atual) ? atual : "";
}

// --- resumo ---
function contar(lista, chave) {
  const m = new Map();
  lista.forEach((a) => { const k = a[chave] || "-"; m.set(k, (m.get(k) ?? 0) + 1); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function renderTop(alvo, pares, rotulo = (k) => k, campo) {
  if (!pares.length) { alvo.innerHTML = `<p class="empty-state">-</p>`; return; }
  const max = pares[0][1];
  alvo.innerHTML = pares.slice(0, 6).map(([k, n]) => `
    <button class="top-row" data-campo="${campo}" data-valor="${escapeHtml(k)}" title="Filtrar por ${escapeHtml(rotulo(k))}">
      <span class="top-name">${escapeHtml(rotulo(k))}</span>
      <span class="top-bar"><span style="width:${Math.max(4, (n / max) * 100)}%"></span></span>
      <span class="top-n">${n}</span>
    </button>`).join("");
}

document.addEventListener("click", (e) => {
  const row = e.target.closest(".top-row");
  if (!row) return;
  const alvo = { childId: el.fChild, flag: el.fFlag, sourceApp: el.fApp }[row.dataset.campo];
  if (!alvo || row.dataset.valor === "-") return;
  alvo.value = row.dataset.valor;
  aplicarFiltros();
});

function renderResumo() {
  const hoje = new Date().toDateString();
  el.sTotal.textContent = filtrados.length;
  el.sGraves.textContent = filtrados.filter((a) => gravidade(a) >= GRAVE_MIN).length;
  el.sHoje.textContent = filtrados.filter((a) => a.createdAt && new Date(a.createdAt).toDateString() === hoje).length;
  const ultimo = filtrados.reduce((m, a) => (a.createdAt > (m ?? "") ? a.createdAt : m), null);
  el.sUltimo.textContent = ultimo ? quandoRelativo(ultimo) : "-";

  renderTop(el.topFlags, contar(filtrados, "flag"), nomeFlag, "flag");
  renderTop(el.topApps, contar(filtrados, "sourceApp"), (k) => k, "sourceApp");
  renderTop(el.topChildren, contar(filtrados, "childId"), nomeFilho, "childId");
  renderDias();
}

function renderDias() {
  const dias = Number(el.fPeriod.value) || 30;
  const n = Math.min(Math.max(dias, 7), 31);
  const base = new Date(); base.setHours(0, 0, 0, 0);
  const cont = new Map();
  filtrados.forEach((a) => {
    if (!a.createdAt) return;
    const d = new Date(a.createdAt); d.setHours(0, 0, 0, 0);
    cont.set(d.getTime(), (cont.get(d.getTime()) ?? 0) + 1);
  });
  const barras = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base); d.setDate(base.getDate() - i);
    barras.push({ d, v: cont.get(d.getTime()) ?? 0 });
  }
  const max = Math.max(1, ...barras.map((b) => b.v));
  el.chartDays.innerHTML = barras.map((b, i) => `
    <div class="bar" title="${b.d.toLocaleDateString("pt-BR")}: ${b.v} alerta(s)">
      <span class="bar-v">${b.v || ""}</span>
      <span class="bar-fill" style="height:${(b.v / max) * 100}%"></span>
      <span class="bar-x">${i % Math.ceil(n / 8) === 0 || i === n - 1 ? b.d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : ""}</span>
    </div>`).join("");
}

// --- lista ---
function renderLista() {
  el.alertsList.innerHTML = "";
  el.alertsEmpty.classList.toggle("hidden", filtrados.length > 0);
  el.alertsCount.textContent = filtrados.length ? `(${filtrados.length})` : "";
  filtrados.slice(0, mostrando).forEach((a) => el.alertsList.appendChild(renderAlertCard(a)));
  el.moreBtn.classList.toggle("hidden", filtrados.length <= mostrando);
}

function renderAlertCard(alert) {
  const card = document.createElement("details");
  const g = gravidade(alert);
  card.className = `alert-card sev-${g}`;
  const when = alert.createdAt ? new Date(alert.createdAt).toLocaleString("pt-BR") : "-";
  card.innerHTML = `
    <summary>
      <div class="alert-header">
        <span class="alert-flag">${escapeHtml(nomeFlag(alert.flag))}${g >= GRAVE_MIN ? " · grave" : ""}</span>
        <span class="alert-time">${when}</span>
      </div>
      <p class="alert-motivo">${escapeHtml(alert.motivo ?? "")}</p>
      <div class="alert-meta">
        <span>Filho: ${escapeHtml(nomeFilho(alert.childId))}</span>
        <span>App: ${escapeHtml(alert.sourceApp || "-")}</span>
        <span>Dispositivo: ${escapeHtml((alert.deviceId || "-").slice(0, 12))}</span>
        <span>Análise: ${escapeHtml(NOMES_PROVEDOR[alert.provider_used] ?? alert.provider_used ?? "-")}</span>
      </div>
    </summary>
    <div class="alert-text">
      <span class="hint">Texto capturado</span>
      <pre>${escapeHtml(alert.capturedText || "(vazio)")}</pre>
    </div>`;
  return card;
}

// --- CSV ---
function exportarCsv() {
  const cols = [
    ["Data", (a) => (a.createdAt ? new Date(a.createdAt).toLocaleString("pt-BR") : "")],
    ["Gravidade", (a) => gravidade(a)],
    ["Tipo", (a) => nomeFlag(a.flag)],
    ["Motivo", (a) => a.motivo ?? ""],
    ["Filho", (a) => (a.childId ? nomeFilho(a.childId) : "")],
    ["App", (a) => a.sourceApp ?? ""],
    ["Dispositivo", (a) => a.deviceId ?? ""],
    ["Analise", (a) => a.provider_used ?? ""],
    ["Texto capturado", (a) => a.capturedText ?? ""],
  ];
  const esc = (v) => `"${String(v).replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
  const linhas = [cols.map((c) => esc(c[0])).join(";"), ...filtrados.map((a) => cols.map((c) => esc(c[1](a))).join(";"))];
  const blob = new Blob(["﻿" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {
    href: url, download: `netkids-alertas-${new Date().toISOString().slice(0, 10)}.csv`,
  });
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- configuracao da IA (sem Cloud Functions) ---
// O painel grava um pedido em settings_requests; o ai-worker (GitHub Actions, a cada ~10 min)
// valida, criptografa a chave, aplica em ai_settings e apaga o pedido.
el.providerSelect.addEventListener("change", () => {
  el.apiKeyRow.classList.toggle("hidden", el.providerSelect.value === "local_gratis");
});

el.saveSettingsBtn.addEventListener("click", async () => {
  const familyId = localStorage.getItem(FAMILY_ID_KEY);
  const provider = el.providerSelect.value;
  const apiKey = el.apiKeyInput.value.trim();
  el.settingsStatus.textContent = "Enviando…";
  try {
    await addDoc(collection(db, "families", familyId, "settings_requests"), {
      provider,
      apiKey: provider !== "local_gratis" && apiKey ? apiKey : null,
      requestedBy: auth.currentUser.uid,
      createdAt: serverTimestamp(),
    });
    el.apiKeyInput.value = "";
    pedidoEnviadoEm = Date.now();
    el.settingsStatus.textContent = "Pedido enviado. O robô do GitHub aplica na próxima execução.";
  } catch (err) {
    el.settingsStatus.textContent = `Erro: ${err.message}`;
  }
});

function renderStatusConfig(ai) {
  el.currentProvider.textContent = NOMES_PROVEDOR[ai?.current_provider] ?? ai?.current_provider ?? "Local (grátis)";
  const u = ai?.last_update;
  if (!u?.at) return;
  const quando = new Date(u.at);
  if (pedidoEnviadoEm && quando.getTime() < pedidoEnviadoEm) return; // ainda esperando o pedido novo
  const txt = u.status === "aplicado"
    ? `Aplicado ${quandoRelativo(u.at)}: ${NOMES_PROVEDOR[u.provider] ?? u.provider}${u.key_updated ? " (chave nova)" : ""}.`
    : `Não aplicado ${quandoRelativo(u.at)}: ${u.message ?? "erro"}`;
  el.settingsStatus.textContent = txt;
}

// --- assinaturas ---
function assinarAlertas(familyId) {
  if (unsubscribeAlerts) unsubscribeAlerts();
  const dias = Number(el.fPeriod.value);
  const col = collection(db, "families", familyId, "alerts");
  const q = dias
    ? query(col, where("createdAt", ">=", new Date(Date.now() - dias * 86400000).toISOString()), orderBy("createdAt", "desc"), limit(MAX_ALERTAS))
    : query(col, orderBy("createdAt", "desc"), limit(MAX_ALERTAS));

  unsubscribeAlerts = onSnapshot(q, (snapshot) => {
    todosAlertas = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    preencherOpcoes(el.fChild, new Set(todosAlertas.map((a) => a.childId).filter(Boolean)), nomeFilho);
    preencherOpcoes(el.fFlag, new Set(todosAlertas.map((a) => a.flag).filter(Boolean)), nomeFlag);
    preencherOpcoes(el.fApp, new Set(todosAlertas.map((a) => a.sourceApp).filter(Boolean)));
    aplicarFiltros();
  }, (err) => {
    el.alertsEmpty.classList.remove("hidden");
    el.alertsEmpty.textContent = `Erro ao carregar alertas: ${err.message}`;
  });
}

function startFamilySubscriptions(familyId) {
  showScreen("dashboard");
  // o navegador as vezes preenche a busca com o e-mail salvo; comeca sempre limpa
  el.fText.value = "";
  familiaAtual = familyId;

  unsubscribeFamily = onSnapshot(doc(db, "families", familyId), (snap) => {
    const data = snap.data();
    if (!data) return;
    if (!pedidoEnviadoEm) {
      el.providerSelect.value = data.ai_settings?.current_provider ?? "local_gratis";
      el.apiKeyRow.classList.toggle("hidden", el.providerSelect.value === "local_gratis");
    }
    renderStatusConfig(data.ai_settings);
  });

  assinarAlertas(familyId);
  assinarDispositivos(familyId);
}

function teardownFamilySubscriptions() {
  extras.forEach((u) => u());
  extras = [];
  if (unsubscribeAlerts) unsubscribeAlerts();
  if (unsubscribeFamily) unsubscribeFamily();
  unsubscribeAlerts = null;
  unsubscribeFamily = null;
  familiaAtual = null;
}

// --- dispositivos, pedidos de acesso e robo ---
let extras = [];
let dispositivos = [];
let pedidos = [];
let controles = {};   // controls/{uid}: o que o pai pediu (liberada/cortada)
let sites = [];          // recentes + de risco (sem repetir)
let sitesRecentes = [];
let sitesRisco = [];
const PASSO_SITES = 300;
let limiteSites = PASSO_SITES;
let pararSitesRecentes = null;
let contagens = null;     // { total, perigoso, improprio, ok, nao_verificado }
let familiaSites = null;
let bloqueio = { dominios: [], manuais: [], permitidos: [] }; // config/bloqueio
let nomes = { filhos: {}, aparelhos: {} };                      // config/nomes (correções do pai)
const nomeFilho = (id) => (id && nomes.filhos[id]) || id || "-";
const nomeAparelho = (d) => nomes.aparelhos[d.id] || d.hostname || d.deviceId || d.id;
let roboLastRun = null;
let roboErro = "";
const aprovando = new Set();

function assinarDispositivos(familyId) {
  extras.push(onSnapshot(collection(db, "families", familyId, "devices"), (s) => {
    dispositivos = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderDispositivos();
  }, () => {}));
  extras.push(onSnapshot(collection(db, "families", familyId, "device_requests"), (s) => {
    pedidos = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderDispositivos();
  }, () => {}));
  extras.push(onSnapshot(collection(db, "families", familyId, "controls"), (s) => {
    controles = Object.fromEntries(s.docs.map((d) => [d.id, d.data()]));
    renderDispositivos();
  }, () => {}));
  familiaSites = familyId;
  limiteSites = PASSO_SITES;
  ouvirSitesRecentes();
  extras.push(() => { if (pararSitesRecentes) pararSitesRecentes(); pararSitesRecentes = null; });
  // os de risco vêm numa consulta própria: não somem atrás dos 300 mais recentes
  extras.push(onSnapshot(query(collection(db, "families", familyId, "sites"), where("selo", "in", ["perigoso", "improprio"]), limit(1000)), (s) => {
    sitesRisco = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    juntarSites();
  }, () => {}));
  extras.push(onSnapshot(doc(db, "families", familyId, "config", "bloqueio"), (s) => {
    const d = s.data() ?? {};
    bloqueio = { dominios: d.dominios ?? [], manuais: d.manuais ?? [], permitidos: d.permitidos ?? [] };
    renderSites();
  }, () => {}));
  extras.push(onSnapshot(doc(db, "families", familyId, "config", "sites"), (s) => {
    const c = s.data();
    el.bPerigosos.checked = c?.bloquearPerigosos ?? true;
    el.bImproprios.checked = c?.bloquearImproprios ?? false;
  }, () => {}));
  extras.push(onSnapshot(doc(db, "families", familyId, "config", "nomes"), (s) => {
    const d = s.data() ?? {};
    nomes = { filhos: d.filhos ?? {}, aparelhos: d.aparelhos ?? {} };
    renderDispositivos();
    renderSites();
    if (todosAlertas.length) aplicarFiltros();
  }, () => {}));
  extras.push(onSnapshot(doc(db, "families", familyId, "config", "robo"), (s) => {
    const d = s.data();
    roboLastRun = d?.lastRun?.toDate?.() ?? null;
    roboErro = d?.lastError ?? "";
    renderRobo();
  }, () => {}));
  extras.push(onSnapshot(doc(db, "families", familyId, "config", "notificacoes"), (s) => {
    const c = s.data();
    if (document.activeElement && el.nSaveBtn.parentElement.contains(document.activeElement)) return;
    el.nEmail.value = c?.email ?? auth.currentUser?.email ?? "";
    el.nGrave.checked = c?.avisoGrave ?? true;
    el.nOffline.checked = c?.avisoOffline ?? true;
    el.nResumo.value = c?.resumo ?? "diario";
  }, () => {}));
}

function renderRobo() {
  const erro = roboErro;
  if (!roboLastRun) {
    el.roboStatus.textContent = "Robô: não instalado";
    el.roboStatus.className = "pill robo off";
    return;
  }
  const min = (Date.now() - roboLastRun.getTime()) / 60000;
  el.roboStatus.textContent = erro ? "Robô: com erro" : `Robô: ${quandoRelativo(roboLastRun.toISOString())}`;
  el.roboStatus.className = `pill robo ${erro || min > 20 ? "off" : "on"}`;
  if (familiaAtual) renderCabecalho();
  el.roboStatus.title = erro ? `Último erro: ${erro}` : "Robô que aprova dispositivos e envia e-mails (roda a cada 5 min)";
}

function statusDispositivo(d) {
  const visto = d.lastSeen?.toDate?.();
  if (!visto) return { cls: "off", txt: "sem sinal" };
  const min = (Date.now() - visto.getTime()) / 60000;
  if (min <= 15) return { cls: "on", txt: "online" };
  if (min < 24 * 60) return { cls: "warn", txt: `visto ${quandoRelativo(visto.toISOString())}` };
  return { cls: "off", txt: `sem sinal ${quandoRelativo(visto.toISOString())}` };
}

function renderDispositivos() {
  el.requestsBox.classList.toggle("hidden", pedidos.length === 0);
  el.requestsList.innerHTML = pedidos.map((p) => `
    <div class="row">
      <span class="dev-ico"><svg><use href="#i-${p.platform === "android" ? "phone" : "laptop"}"/></svg></span>
      <div class="row-main">
        <strong>${escapeHtml(p.hostname || p.deviceId || p.id)}</strong>
        <span class="row-sub">${escapeHtml(nomeFilho(p.childId))} · ${escapeHtml(p.platform || "-")}</span>
      </div>
      ${p.approved || aprovando.has(p.id)
        ? `<span class="row-meta">Aprovado, liberando…</span>`
        : `<div class="row-actions">
             <button class="btn btn-sm btn-free" data-aprovar="${escapeHtml(p.id)}">Aprovar</button>
             <button class="btn btn-sm btn-ghost" data-recusar="${escapeHtml(p.id)}">Recusar</button>
           </div>`}
    </div>`).join("");

  el.devicesEmpty.classList.toggle("hidden", dispositivos.length > 0);
  // nao redesenha enquanto o pai digita o tempo do corte (perderia o que foi digitado)
  const foco = document.activeElement;
  if (foco && el.devicesList.contains(foco) && /INPUT|SELECT/.test(foco.tagName)) { redesenharDepois = true; return; }
  redesenharDepois = false;
  el.devicesList.innerHTML = dispositivos
    .sort((a, b) => (b.lastSeen?.toMillis?.() ?? 0) - (a.lastSeen?.toMillis?.() ?? 0))
    .map((d) => {
      const st = statusDispositivo(d);
      const net = estadoInternet(d);
      const cortada = net.pedido === "cortada";
      const volta = net.ate ? ` · volta às ${horaCurta(net.ate)} (${faltaTexto(net.ate)})` : "";
      const chip = net.aguardando
        ? `<span class="chip chip-wait">${escapeHtml(net.txt)}</span>`
        : cortada
          ? `<span class="chip chip-cut"><svg><use href="#i-wifi-off"/></svg>Internet cortada${escapeHtml(volta)}</span>`
          : `<span class="chip chip-free"><svg><use href="#i-wifi"/></svg>Internet liberada</span>`;
      return `<article class="dev ${cortada ? "is-cut" : ""} ${abertos.has(d.id) ? "aberto" : ""}" data-dev="${escapeHtml(d.id)}" title="Clique para ver o gráfico de alertas">
        <div class="dev-body">
          <div class="dev-top">
            <span class="dev-ico"><svg><use href="#i-${d.platform === "android" ? "phone" : "laptop"}"/></svg></span>
            <div class="dev-id">
              <div class="dev-name">${escapeHtml(nomeFilho(d.childId))}<button class="icon-btn" data-editar="${escapeHtml(d.id)}" title="Corrigir nomes" aria-label="Corrigir nomes"><svg><use href="#i-edit"/></svg></button></div>
              <div class="dev-sub">${escapeHtml(nomeAparelho(d))}${d.version ? " · v" + escapeHtml(d.version) : ""}</div>
              <span class="online ${st.cls}"><span class="dot ${st.cls}"></span>${escapeHtml(st.txt)}</span>
            </div>
          </div>
          ${linhaNumeros(d)}
          <div class="dev-state">${chip}</div>
          ${d.protecao && d.protecao !== "ok" ? `<div class="dev-warn"><svg><use href="#i-alert"/></svg>${escapeHtml(NOMES_PROTECAO[d.protecao] ?? d.protecao)}</div>` : ""}
          ${cortada
            ? `<button class="btn btn-free btn-block dev-btn" data-internet="liberada" data-uid="${escapeHtml(d.id)}"><svg><use href="#i-wifi"/></svg>Liberar internet</button>`
            : `<div class="dev-acoes">
                <button class="btn btn-cut dev-btn" data-internet="cortada" data-uid="${escapeHtml(d.id)}"><svg><use href="#i-wifi-off"/></svg>Cortar internet</button>
                <form class="dev-timer" data-timer="${escapeHtml(d.id)}" title="Cortar por um tempo: digite 30 (minutos), 2h ou 1h30 e tecle Enter">
                  <svg><use href="#i-clock"/></svg>
                  <input type="text" name="tempo" inputmode="text" placeholder="tempo" maxlength="8" autocomplete="off" value="${escapeHtml(tempoDigitado[d.id] ?? "")}" aria-label="Cortar por um tempo (ex.: 30, 2h, 1h30)" />
                  <button type="submit" aria-label="Cortar por esse tempo"><svg><use href="#i-arrow"/></svg></button>
                </form>
              </div>`}
          ${miniGrafico(d)}
        </div>
      </article>`;
    }).join("");
  renderInicio();
}

const NOMES_PROTECAO = {
  vpn_desligada: "Proteção (VPN) desligada no aparelho",
  dns_privado: "DNS privado ligado no aparelho: o registro de sites pode falhar",
  sem_permissao_vpn: "Falta permitir a VPN no aparelho",
};

// pedido = o que o pai mandou; aplicado = o que o agente confirmou no ultimo sinal.
// Corte com tempo (controls.ate): depois do horario conta como liberada
// (o aparelho libera sozinho; o robo tambem marca como liberada).
function estadoInternet(d) {
  const c = controles[d.id] ?? {};
  const ate = c.internet === "cortada" && c.ate ? c.ate : null;
  const vencido = ate && new Date(ate) <= new Date();
  const pedido = c.internet === "cortada" && !vencido ? "cortada" : "liberada";
  const aplicado = d.internet ?? "liberada";
  if (pedido === aplicado || vencido) return { pedido, ate: vencido ? null : ate, aguardando: false, txt: pedido === "cortada" ? "Internet cortada" : "Internet liberada" };
  return { pedido, ate, aguardando: true, txt: pedido === "cortada" ? "Cortando… aguardando o aparelho" : "Liberando… aguardando o aparelho" };
}

let redesenharDepois = false;
const tempoDigitado = {}; // uid -> { qtd, un }
function horaCurta(iso) { return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); }
function faltaTexto(iso) {
  const min = Math.max(1, Math.round((new Date(iso) - Date.now()) / 60000));
  return min < 60 ? `em ${min} min` : `em ${Math.floor(min / 60)} h${min % 60 ? " " + (min % 60) + " min" : ""}`;
}
el.devicesList.addEventListener("input", (e) => {
  const f = e.target.closest("[data-timer]");
  if (f) tempoDigitado[f.dataset.timer] = f.tempo.value;
});
// "30" = 30 min · "45min" · "2h" · "1h30" · "1,5h"
function lerTempo(txt) {
  const t = String(txt || "").trim().toLowerCase().replace(",", ".").replace(/\s+/g, "");
  let m = t.match(/^(\d+(?:\.\d+)?)(?:m|min|mins|minutos?)?$/);
  if (m) return Math.round(Number(m[1]));
  m = t.match(/^(\d+(?:\.\d+)?)(?:h|hr|hs|horas?)(\d{1,2})?(?:m|min)?$/);
  if (m) return Math.round(Number(m[1]) * 60 + Number(m[2] || 0));
  return 0;
}
el.devicesList.addEventListener("focusout", () => setTimeout(() => {
  if (redesenharDepois && !el.devicesList.contains(document.activeElement)) renderDispositivos();
}, 0));

async function pedirInternet(uid, internet, ate = null, btn = null) {
  if (btn) btn.disabled = true;
  try {
    await setDoc(doc(db, "families", familiaAtual, "controls", uid), {
      internet, ate, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp(),
    });
    toast(internet === "liberada" ? "Pedido enviado: liberando a internet…"
      : ate ? `Pedido enviado: internet cortada até as ${horaCurta(ate)}.` : "Pedido enviado: cortando a internet…");
  } catch (err) {
    if (btn) btn.disabled = false;
    alert(`Não foi possível: ${err.message}`);
  }
}

el.devicesList.addEventListener("submit", (e) => {
  const f = e.target.closest("[data-timer]");
  if (!f || !familiaAtual) return;
  e.preventDefault();
  const minutos = Math.min(lerTempo(f.tempo.value), 7 * 24 * 60);
  if (!minutos) { f.tempo.focus(); toast("Digite o tempo: 30 (minutos), 2h ou 1h30."); return; }
  const ate = new Date(Date.now() + minutos * 60000).toISOString();
  delete tempoDigitado[f.dataset.timer];
  f.tempo.blur();
  pedirInternet(f.dataset.timer, "cortada", ate, f.querySelector("button"));
});

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-internet]");
  if (!btn || !familiaAtual) return;
  const { internet, uid } = btn.dataset;
  pedirInternet(uid, internet, null, btn);
});

// --- sites acessados ---
function ouvirSitesRecentes() {
  if (pararSitesRecentes) pararSitesRecentes();
  pararSitesRecentes = onSnapshot(query(collection(db, "families", familiaSites, "sites"), orderBy("ultimo", "desc"), limit(limiteSites)), (s) => {
    sitesRecentes = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    juntarSites();
    agendarContagens();
  }, (err) => { el.sitesEmpty.classList.remove("hidden"); el.sitesEmpty.textContent = `Erro ao carregar sites: ${err.message}`; });
}
function juntarSites() {
  const m = new Map();
  [...sitesRisco, ...sitesRecentes].forEach((x) => m.set(x.id, x));
  sites = [...m.values()].sort((a, b) => String(b.ultimo ?? "").localeCompare(String(a.ultimo ?? "")));
  renderSites();
}
// total real de sites e por selo (contagem no servidor, não baixa a lista toda)
let timerContagens;
function agendarContagens() { clearTimeout(timerContagens); timerContagens = setTimeout(atualizarContagens, 1500); }
async function atualizarContagens() {
  if (!familiaSites) return;
  try {
    const col = collection(db, "families", familiaSites, "sites");
    const [total, ...porSelo] = await Promise.all([
      getCountFromServer(col),
      ...["perigoso", "improprio", "ok", "nao_verificado"].map((x) => getCountFromServer(query(col, where("selo", "==", x)))),
    ]);
    contagens = { total: total.data().count };
    ["perigoso", "improprio", "ok", "nao_verificado"].forEach((x, i) => { contagens[x] = porSelo[i].data().count; });
    renderSites();
  } catch (e) { /* sem contagem: mostra só o que foi carregado */ }
}

const SELOS = {
  perigoso: { icone: "🔴", nome: "Perigoso" },
  improprio: { icone: "🟠", nome: "Impróprio" },
  ok: { icone: "🟢", nome: "Seguro" },
  nao_verificado: { icone: "⚪", nome: "Não verificado" },
};
const ORDEM_SELO = { perigoso: 0, improprio: 1, nao_verificado: 2, ok: 3 };
el.sitesFiltro.addEventListener("change", renderSites);

const FILTROS_SELO = ["perigoso", "improprio", "ok", "nao_verificado"];
function renderSites() {
  const filtro = el.sitesFiltro.value;
  const lista = filtro === "risco"
    ? sites.filter((x) => x.selo === "perigoso" || x.selo === "improprio")
    : filtro === "bloqueados"
      ? sites.filter((x) => estaBloqueado(x.dominio || x.id))
      : FILTROS_SELO.includes(filtro)
        ? sites.filter((x) => (SELOS[x.selo] ? x.selo : "nao_verificado") === filtro)
        : [...sites].sort((a, b) => (ORDEM_SELO[a.selo] ?? 9) - (ORDEM_SELO[b.selo] ?? 9));

  // total real (servidor) no título e por selo na legenda
  const total = contagens?.total ?? sites.length;
  el.sitesCount.textContent = total ? `· ${total.toLocaleString("pt-BR")} no total` : "";
  FILTROS_SELO.forEach((x) => {
    const n = contagens?.[x] ?? sites.filter((s) => (SELOS[s.selo] ? s.selo : "nao_verificado") === x).length;
    const elc = document.getElementById("c-" + x);
    if (elc) elc.textContent = n.toLocaleString("pt-BR");
  });
  document.querySelectorAll("[data-sel-filtro]").forEach((b) => b.classList.toggle("ativo", b.dataset.selFiltro === filtro));

  el.sitesEmpty.textContent = !sites.length ? "Nenhum site registrado ainda."
    : filtro === "bloqueados" ? "Nenhum site do relatório está bloqueado."
    : filtro === "risco" ? "Nenhum site perigoso ou impróprio. 👍" : "Nenhum site nesse filtro.";
  el.sitesEmpty.classList.toggle("hidden", lista.length > 0);

  const abertos = new Set([...el.sitesList.querySelectorAll("details[open]")].map((d) => d.dataset.site));
  el.sitesList.innerHTML = lista.slice(0, limiteSites).map((x) => {
    const dom = x.dominio || x.id;
    const sel = SELOS[x.selo] ? x.selo : "nao_verificado";
    const filhos = Array.isArray(x.filhos) ? x.filhos.map(nomeFilho).join(", ") : "-";
    return `<details class="site-det" data-site="${escapeHtml(dom)}" ${abertos.has(dom) ? "open" : ""}>
      <summary class="row">
        <i class="sel sel-${sel}"></i>
        <div class="row-main">
          <strong>${escapeHtml(dom)}${estaBloqueado(dom) ? `<span class="chip-block">bloqueado</span>` : ""}</strong>
          <span class="row-sub">${escapeHtml(filhos)} · ${escapeHtml(Number(x.acessos ?? 0).toLocaleString("pt-BR"))} acesso(s)${x.motivo ? " · " + escapeHtml(x.motivo) : ""}${x.ultimo ? " · " + escapeHtml(quandoRelativo(x.ultimo)) : ""}</span>
        </div>
        ${botaoBloqueio(dom)}
      </summary>
      ${detalheSite(x, dom, sel)}
    </details>`;
  }).join("");

  const mais = document.getElementById("sites-mais");
  const podeMais = (filtro === "todos" || filtro === "ok" || filtro === "nao_verificado") && sitesRecentes.length >= limiteSites;
  mais.classList.toggle("hidden", !podeMais);
  document.getElementById("sites-mostrando").textContent = lista.length
    ? `Mostrando ${Math.min(lista.length, limiteSites).toLocaleString("pt-BR")}${filtro === "todos" ? " de " + total.toLocaleString("pt-BR") : ""} · toque num site para ver o porquê do selo` : "";
  renderManuais();
  renderInicio();
}

// Explicação técnica do selo + onde conferir (sem link para o site em si)
const POR_QUE = {
  perigoso: (x) => x.fonte === "google"
    ? `O Google Safe Browsing lista este endereço como ameaça (${x.motivo || "risco de segurança"}). É a mesma lista que faz o Chrome mostrar a tela vermelha de "site perigoso".`
    : "O filtro de segurança da Cloudflare (DNS 1.1.1.2) bloqueia este domínio por estar ligado a vírus, golpes (phishing), sites falsos ou redes de anúncios maliciosos. Muitas vezes é um domínio que roda escondido dentro de outros sites (anúncios, rastreadores, downloads), e não um site que a criança digitou.",
  improprio: () => "O filtro familiar da Cloudflare (DNS 1.1.1.3) classifica este domínio como conteúdo adulto. Domínios com \"cdn\" ou \"srv\" costumam ser servidores de imagens e vídeos desses sites, carregados junto com a página.",
  ok: (x) => `Nenhum dos filtros consultados (Cloudflare${x.fonte === "google" ? " e Google" : ""}) marcou este domínio como perigoso ou impróprio.`,
  nao_verificado: () => "Ainda não deu para consultar os filtros de segurança. O robô tenta de novo na próxima rodada (~30 min).",
};
function detalheSite(x, dom, sel) {
  const d = (v) => (v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "-");
  const hosts = (Array.isArray(x.hosts) ? x.hosts : []).filter((h) => h !== dom);
  const q = encodeURIComponent(dom);
  return `<div class="site-info">
    <p><b>Por que ${escapeHtml(SELOS[sel].nome.toLowerCase())}:</b> ${escapeHtml(POR_QUE[sel](x))}</p>
    <div class="site-dados">
      <span><b>Primeiro acesso</b>${escapeHtml(d(x.primeiro))}</span>
      <span><b>Último acesso</b>${escapeHtml(d(x.ultimo))}</span>
      <span><b>Acessos</b>${escapeHtml(Number(x.acessos ?? 0).toLocaleString("pt-BR"))}</span>
      <span><b>Verificado em</b>${escapeHtml(d(x.checkedAt))}</span>
      ${hosts.length ? `<span class="full"><b>Endereços vistos</b>${hosts.map(escapeHtml).join(", ")}</span>` : ""}
    </div>
    <p class="site-links">Conferir em fontes independentes:
      <a href="https://www.virustotal.com/gui/domain/${q}" target="_blank" rel="noopener noreferrer">VirusTotal</a> ·
      <a href="https://transparencyreport.google.com/safe-browsing/search?url=${q}" target="_blank" rel="noopener noreferrer">Google Safe Browsing</a> ·
      <a href="https://radar.cloudflare.com/domains/domain/${q}" target="_blank" rel="noopener noreferrer">Cloudflare Radar</a>
    </p>
    <p class="muted small">Por segurança, o painel não abre o site em si.</p>
  </div>`;
}

// botões dentro da linha não abrem/fecham o detalhe
el.sitesList.addEventListener("click", (e) => {
  if (e.target.closest("summary") && e.target.closest("button")) e.preventDefault();
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-sel-filtro]");
  if (!b) return;
  el.sitesFiltro.value = b.dataset.selFiltro;
  renderSites();
});
document.getElementById("sites-mais").addEventListener("click", () => {
  limiteSites += PASSO_SITES;
  ouvirSitesRecentes();
});

// --- bloqueio manual ---
// Efetivo nos aparelhos = (dominios do robo + manuais) - permitidos
function estaBloqueado(dom) {
  return !bloqueio.permitidos.includes(dom) && (bloqueio.manuais.includes(dom) || bloqueio.dominios.includes(dom));
}
function botaoBloqueio(dom) {
  return estaBloqueado(dom)
    ? `<button class="btn btn-xs btn-ghost" data-desbloquear="${escapeHtml(dom)}">Desbloquear</button>`
    : `<button class="btn btn-xs btn-cut" data-bloquear="${escapeHtml(dom)}">Bloquear</button>`;
}
function renderManuais() {
  const lista = document.getElementById("m-lista");
  lista.innerHTML = bloqueio.manuais.length ? bloqueio.manuais.slice().sort().map((d) => `
    <div class="row">
      <i class="sel sel-perigoso"></i>
      <div class="row-main"><strong>${escapeHtml(d)}</strong><span class="row-sub">bloqueado por você</span></div>
      <button class="btn btn-xs btn-ghost" data-desbloquear="${escapeHtml(d)}">Desbloquear</button>
    </div>`).join("") : "";
}
function normalizarDominio(txt) {
  let d = String(txt || "").trim().toLowerCase();
  d = d.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].replace(/:\d+$/, "").replace(/^www\./, "").replace(/\.$/, "");
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) && d.length <= 253 ? d : "";
}
async function mudarBloqueio(dom, bloquear) {
  const ref = doc(db, "families", familiaAtual, "config", "bloqueio");
  const automatico = bloqueio.dominios.includes(dom);
  const dados = bloquear
    ? { manuais: arrayUnion(dom), permitidos: arrayRemove(dom) }
    // site bloqueado pelo robo: entra em "permitidos" para o pai poder liberar
    : { manuais: arrayRemove(dom), permitidos: automatico ? arrayUnion(dom) : arrayRemove(dom) };
  await setDoc(ref, { ...dados, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() }, { merge: true });
  toast(bloquear ? `${dom} bloqueado. Chega aos aparelhos em até ~10 min.` : `${dom} desbloqueado.`);
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-bloquear], [data-desbloquear]");
  if (!b || !familiaAtual) return;
  const bloquear = "bloquear" in b.dataset;
  const dom = bloquear ? b.dataset.bloquear : b.dataset.desbloquear;
  if (bloquear && !confirm(`Bloquear ${dom} em todos os aparelhos?`)) return;
  b.disabled = true;
  try { await mudarBloqueio(dom, bloquear); }
  catch (err) { b.disabled = false; alert(`Não foi possível: ${err.message}`); }
});
document.getElementById("m-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("m-dominio");
  const status = document.getElementById("m-status");
  const dom = normalizarDominio(input.value);
  if (!dom) { status.textContent = "Digite um site válido, ex.: tiktok.com"; return; }
  status.textContent = "Salvando…";
  try { await mudarBloqueio(dom, true); input.value = ""; status.textContent = ""; }
  catch (err) { status.textContent = `Erro: ${err.message}`; }
});

[el.bPerigosos, el.bImproprios].forEach((c) => c.addEventListener("change", async () => {
  el.bStatus.textContent = "Salvando…";
  try {
    await setDoc(doc(db, "families", familiaAtual, "config", "sites"), {
      bloquearPerigosos: el.bPerigosos.checked, bloquearImproprios: el.bImproprios.checked,
      updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp(),
    });
    el.bStatus.textContent = "Salvo. Vale nos aparelhos em até ~40 min.";
    setTimeout(() => (el.bStatus.textContent = ""), 4000);
  } catch (err) {
    el.bStatus.textContent = `Erro: ${err.message}`;
  }
}));

document.addEventListener("click", async (e) => {
  const aprovar = e.target.closest("[data-aprovar]");
  const recusar = e.target.closest("[data-recusar]");
  if (!aprovar && !recusar || !familiaAtual) return;
  const id = (aprovar || recusar).dataset[aprovar ? "aprovar" : "recusar"];
  const ref = doc(db, "families", familiaAtual, "device_requests", id);
  try {
    if (aprovar) {
      aprovando.add(id); renderDispositivos();
      await updateDoc(ref, { approved: true, decidedBy: auth.currentUser.uid, decidedAt: serverTimestamp() });
    } else if (confirm("Recusar este dispositivo? Ele não vai enviar alertas.")) {
      await deleteDoc(ref);
    }
  } catch (err) {
    aprovando.delete(id); renderDispositivos();
    alert(`Não foi possível: ${err.message}`);
  }
});

el.nSaveBtn.addEventListener("click", async () => {
  const email = el.nEmail.value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { el.nStatus.textContent = "E-mail inválido."; return; }
  el.nStatus.textContent = "Salvando…";
  try {
    await setDoc(doc(db, "families", familiaAtual, "config", "notificacoes"), {
      email, avisoGrave: el.nGrave.checked, avisoOffline: el.nOffline.checked, resumo: el.nResumo.value,
      updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp(),
    });
    el.nStatus.textContent = "Avisos salvos.";
    setTimeout(() => (el.nStatus.textContent = ""), 3000);
  } catch (err) {
    el.nStatus.textContent = `Erro: ${err.message}`;
  }
});

// atualiza os "há X min" sem recarregar
setInterval(() => { if (familiaAtual) { renderDispositivos(); renderRobo(); renderSites(); } }, 60000);

// --- abas ---
const ABAS = ["inicio", "alertas", "sites", "ajustes"];
function mostrarAba(nome) {
  if (!ABAS.includes(nome)) nome = "inicio";
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("hidden", p.dataset.panel !== nome));
  document.querySelectorAll(".tab[data-tab]").forEach((t) => {
    const ativa = t.dataset.tab === nome;
    t.classList.toggle("active", ativa);
    t.setAttribute("aria-selected", ativa ? "true" : "false");
  });
  if (location.hash !== "#" + nome) history.replaceState(null, "", "#" + nome);
  window.scrollTo({ top: 0, behavior: "instant" });
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab], [data-goto]");
  if (t) mostrarAba(t.dataset.tab || t.dataset.goto);
  // atalhos dos números: já abrem a lista certa
  const a = e.target.closest("[data-rolar], [data-sites-filtro], [data-ordem]");
  if (!a) return;
  if (a.dataset.sitesFiltro) { el.sitesFiltro.value = a.dataset.sitesFiltro; renderSites(); }
  if (a.dataset.ordem === "graves") document.getElementById("sort-severity").click();
  if (a.dataset.rolar) setTimeout(() => document.getElementById(a.dataset.rolar)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
});
window.addEventListener("hashchange", () => mostrarAba(location.hash.slice(1)));
mostrarAba(location.hash.slice(1));

// --- tela inicial ---
function renderInicio() {
  const h = new Date().getHours();
  document.getElementById("h-saudacao").textContent = h >= 5 && h < 12 ? "Bom dia ☀️" : h >= 12 && h < 18 ? "Boa tarde 👋" : "Boa noite 🌙";

  const online = dispositivos.filter((d) => statusDispositivo(d).cls === "on").length;
  const cortados = dispositivos.filter((d) => estadoInternet(d).pedido === "cortada").length;
  const graves = todosAlertas.filter((a) => gravidade(a) >= GRAVE_MIN).length;
  const risco = contagens ? (contagens.perigoso + contagens.improprio) : sites.filter((x) => x.selo === "perigoso" || x.selo === "improprio").length;
  document.getElementById("h-online").textContent = online;
  document.getElementById("h-cortados").textContent = cortados;
  document.getElementById("h-graves").textContent = graves;
  document.getElementById("h-risco").textContent = risco;

  renderCabecalho();

  const recentes = [...todosAlertas].sort((x, y) => (y.createdAt ?? "").localeCompare(x.createdAt ?? "")).slice(0, 5);
  document.getElementById("h-recentes").innerHTML = recentes.length ? recentes.map((a) => `
    <div class="row row-click" data-goto="alertas" role="button" tabindex="0">
      <span class="sev-dot ${gravidade(a) >= GRAVE_MIN ? "grave" : ""}"></span>
      <div class="row-main">
        <strong>${escapeHtml(nomeFlag(a.flag))}</strong>
        <span class="row-sub">${escapeHtml(nomeFilho(a.childId))} · ${escapeHtml(a.sourceApp || "-")} · ${escapeHtml(a.motivo ?? "")}</span>
      </div>
      <span class="row-meta">${a.createdAt ? escapeHtml(quandoRelativo(a.createdAt)) : ""}</span>
    </div>`).join("") : `<p class="empty">Nenhum alerta no período. 👍</p>`;

  renderDiasInicio();
  document.querySelectorAll('[data-badge="alertas"]').forEach((b) => { b.textContent = graves; b.classList.toggle("hidden", !graves); });
  document.querySelectorAll('[data-badge="sites"]').forEach((b) => { b.textContent = risco; b.classList.toggle("hidden", !risco); });
}

// --- cabeçalho: data, robô, sinal dos aparelhos, atualização ---
let painelAtualizadoEm = null;
function renderCabecalho() {
  painelAtualizadoEm = new Date();
  const agora = new Date();
  document.getElementById("h-agora").textContent = agora.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" }).replace(/\./g, "") + " · " + horaCurta(agora.toISOString());
  const robo = document.getElementById("h-robo"), roboChip = document.getElementById("h-robo-chip");
  if (!roboLastRun) { robo.textContent = "Robô: não instalado"; roboChip.className = "info-chip off"; }
  else {
    const min = (Date.now() - roboLastRun.getTime()) / 60000;
    robo.textContent = roboErro ? "Robô: com erro" : `Robô verificou ${quandoRelativo(roboLastRun.toISOString())}`;
    roboChip.className = `info-chip ${roboErro || min > 20 ? "off" : "on"}`;
  }
  const online = dispositivos.filter((d) => statusDispositivo(d).cls === "on").length;
  const ultimo = dispositivos.reduce((m, d) => Math.max(m, d.lastSeen?.toMillis?.() ?? 0), 0);
  document.getElementById("h-sinal").textContent = dispositivos.length
    ? `${online} de ${dispositivos.length} online${ultimo ? ` · último sinal ${quandoRelativo(new Date(ultimo).toISOString())}` : ""}`
    : "nenhum aparelho";
  document.getElementById("h-atualizado").textContent = `Painel atualizado às ${horaCurta(painelAtualizadoEm.toISOString())}`;
}
setInterval(() => { if (familiaAtual) renderCabecalho(); }, 60000);

// --- números do filho no cartão do aparelho + mini gráfico ao destacar ---
const abertos = new Set();
function numerosFilho(childId) {
  const semana = Date.now() - 7 * 86400000;
  const alertas = todosAlertas.filter((a) => a.childId === childId && a.createdAt && new Date(a.createdAt).getTime() >= semana);
  const graves = alertas.filter((a) => gravidade(a) >= GRAVE_MIN).length;
  const risco = sites.filter((x) => (x.selo === "perigoso" || x.selo === "improprio") && Array.isArray(x.filhos) && x.filhos.includes(childId)).length;
  const base = new Date(); base.setHours(0, 0, 0, 0);
  const dias = Array.from({ length: 7 }, (_, i) => { const d = new Date(base); d.setDate(base.getDate() - (6 - i)); return d; });
  const cont = dias.map((d) => alertas.filter((a) => { const x = new Date(a.createdAt); x.setHours(0, 0, 0, 0); return x.getTime() === d.getTime(); }).length);
  return { alertas: alertas.length, graves, risco, dias, cont };
}
function linhaNumeros(d) {
  const n = numerosFilho(d.childId);
  return `<div class="dev-nums">
    <button class="dev-num ${n.graves ? "is-alert" : ""}" data-goto="alertas" data-filho="${escapeHtml(d.childId || "")}"><svg><use href="#i-alert"/></svg>${n.alertas} alerta(s)${n.graves ? ` · ${n.graves} grave(s)` : ""}</button>
    <button class="dev-num ${n.risco ? "is-alert" : ""}" data-goto="sites" data-sites-filtro="risco"><svg><use href="#i-globe"/></svg>${n.risco} site(s) de risco</button>
  </div>`;
}
function miniGrafico(d) {
  const n = numerosFilho(d.childId);
  const max = Math.max(1, ...n.cont);
  return `<div class="dev-grafico">
    <span class="muted small">Alertas de ${escapeHtml(nomeFilho(d.childId))} nos últimos 7 dias</span>
    <div class="mini-bars">${n.cont.map((v, i) => `<span title="${n.dias[i].toLocaleDateString("pt-BR")}: ${v}" class="${v ? "on" : ""}" style="height:${Math.max(6, (v / max) * 100)}%"><i>${n.dias[i].toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</i></span>`).join("")}</div>
  </div>`;
}
document.addEventListener("click", (e) => {
  const f = e.target.closest("[data-filho]");
  if (f && f.dataset.filho) { el.fChild.value = f.dataset.filho; aplicarFiltros(); }
  const card = e.target.closest(".dev");
  if (!card || e.target.closest("button, input, form, a")) return;
  const uid = card.dataset.dev;
  abertos.has(uid) ? abertos.delete(uid) : abertos.add(uid);
  card.classList.toggle("aberto", abertos.has(uid));
});

function renderDiasInicio() {
  const alvo = document.getElementById("h-dias");
  const base = new Date(); base.setHours(0, 0, 0, 0);
  const barras = Array.from({ length: 7 }, (_, i) => { const d = new Date(base); d.setDate(base.getDate() - (6 - i)); return { d, v: 0, g: 0 }; });
  todosAlertas.forEach((a) => {
    if (!a.createdAt) return;
    const x = new Date(a.createdAt); x.setHours(0, 0, 0, 0);
    const b = barras.find((b) => b.d.getTime() === x.getTime());
    if (b) { b.v++; if (gravidade(a) >= GRAVE_MIN) b.g++; }
  });
  const max = Math.max(1, ...barras.map((b) => b.v));
  alvo.innerHTML = barras.map((b) => `
    <div class="bar" title="${b.d.toLocaleDateString("pt-BR")}: ${b.v} alerta(s), ${b.g} grave(s)">
      <span class="bar-v">${b.v || ""}</span>
      <span class="bar-fill ${b.g ? "bar-grave" : ""}" style="height:${(b.v / max) * 100}%"></span>
      <span class="bar-x">${b.d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</span>
    </div>`).join("");
}

// --- corrigir nomes (lápis no cartão do aparelho) ---
const dlgNome = document.getElementById("dlg-nome");
let editandoUid = null;
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-editar]");
  if (!b) return;
  const d = dispositivos.find((x) => x.id === b.dataset.editar);
  if (!d) return;
  editandoUid = d.id;
  document.getElementById("nome-filho").value = nomeFilho(d.childId);
  document.getElementById("nome-aparelho").value = nomeAparelho(d);
  document.getElementById("nome-filho-orig").textContent = `Digitado no aparelho: ${d.childId || "-"} (vale para todos os aparelhos desse filho)`;
  document.getElementById("nome-aparelho-orig").textContent = `Nome original: ${d.hostname || d.deviceId || "-"}`;
  dlgNome.showModal();
  document.getElementById("nome-filho").select();
});
document.getElementById("nome-cancelar").addEventListener("click", () => dlgNome.close());
document.getElementById("form-nome").addEventListener("submit", async (e) => {
  e.preventDefault();
  const d = dispositivos.find((x) => x.id === editandoUid);
  if (!d || !familiaAtual) return dlgNome.close();
  const filho = document.getElementById("nome-filho").value.trim();
  const aparelho = document.getElementById("nome-aparelho").value.trim();
  const dados = { aparelhos: { [d.id]: aparelho === (d.hostname || d.deviceId) ? "" : aparelho }, updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() };
  if (d.childId) dados.filhos = { [d.childId]: filho === d.childId ? "" : filho };
  const btn = document.getElementById("nome-salvar");
  btn.disabled = true;
  try {
    await setDoc(doc(db, "families", familiaAtual, "config", "nomes"), dados, { merge: true });
    dlgNome.close();
    toast("Nomes corrigidos.");
  } catch (err) {
    alert(`Não foi possível: ${err.message}`);
  } finally { btn.disabled = false; }
});

let toastTimer;
function toast(msg) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 3200);
}

// --- utilidades ---
function quandoRelativo(iso) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = String(str);
  return div.innerHTML.replace(/"/g, "&quot;");
}

// ---------- Bootstrap ----------

onAuthStateChanged(auth, (user) => {
  teardownFamilySubscriptions();

  if (!user) {
    showScreen("login");
    return;
  }

  el.userEmailLabel.textContent = user.email ?? "";

  const savedFamilyId = localStorage.getItem(FAMILY_ID_KEY);
  if (savedFamilyId) {
    startFamilySubscriptions(savedFamilyId);
  } else {
    showScreen("family");
  }
});
