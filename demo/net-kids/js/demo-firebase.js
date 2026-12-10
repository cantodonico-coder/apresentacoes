/* NET-KIDS · MODO DEMONSTRAÇÃO
   Substitui o Firebase por um banco falso na memória do navegador.
   Nenhum dado sai deste aparelho. Família, aparelhos, alertas e sites são fictícios. */
const agora = () => Date.now();
class Timestamp { constructor(ms){ this.ms = ms; } toDate(){ return new Date(this.ms); } toMillis(){ return this.ms; } }
const ts = (minAtras) => new Timestamp(agora() - minAtras * 60000);
const iso = (minAtras) => new Date(agora() - minAtras * 60000).toISOString();
const FAM = "familia-demo";
try { localStorage.setItem("cp_family_id", FAM); } catch (e) {}

const store = new Map(); // caminho -> dados
const P = (...s) => s.join("/");
function put(path, data){ store.set(path, data); }

// ---- dados fictícios ----
put(P("families", FAM), { nome: "Família Exemplo", ai_settings: { current_provider: "local_gratis",
  last_update: { at: iso(60 * 26), status: "aplicado", provider: "local_gratis" } } });
const A = [
  [34, "site_perigoso", "Criança 1", "navegacao", "PC-SALA", "Vírus ou golpe (Cloudflare)", "Acessou baixar-jogos-gratis.xyz"],
  [12 * 6, "risco_dados_pessoais", "Criança 1", "WhatsApp", "PC-SALA", "Pedido de endereço e nome da escola por contato desconhecido.", "oi, qual escola vc estuda? me passa teu endereço que eu te mando o presente"],
  [95, "site_adulto", "Criança 2", "navegacao", "CELULAR-CRIANCA-2", "Conteúdo adulto (Cloudflare)", "Acessou site-adulto-exemplo.com"],
  [60 * 5, "risco_encontro", "Criança 1", "Discord", "PC-SALA", "Convite para encontro presencial e pedido de segredo.", "bora se ver no shopping sábado? não precisa contar pros teus pais"],
  [60 * 22, "site_perigoso", "Criança 2", "navegacao", "NOTEBOOK-QUARTO", "Golpe/phishing (Google)", "Acessou premio-free-fire-gratis.top"],
  [60 * 30, "risco_dados_pessoais", "Criança 2", "Instagram", "CELULAR-CRIANCA-2", "Compartilhou o número de telefone em comentário público.", "me chama no zap 51 9xxxx-xxxx"],
  [60 * 75, "risco_encontro", "Criança 2", "TikTok", "CELULAR-CRIANCA-2", "Adulto desconhecido pedindo para continuar a conversa em app privado.", "me chama no outro app que lá é mais tranquilo"],
  [60 * 120, "site_adulto", "Criança 2", "navegacao", "NOTEBOOK-QUARTO", "Conteúdo adulto (Cloudflare)", "Acessou cassino-exemplo.net"],
];
A.forEach((a, i) => put(P("families", FAM, "alerts", "a" + i), {
  createdAt: iso(a[0]), flag: a[1], childId: a[2], sourceApp: a[3], deviceId: a[4], motivo: a[5], capturedText: a[6],
  provider_used: a[3] === "navegacao" ? "verificacao_sites" : "local_gratis" }));

put(P("families", FAM, "devices", "d1"), { hostname: "PC-SALA", childId: "Criança 1", platform: "windows", version: "2.3", lastSeen: ts(2), internet: "liberada", protecao: "ok" });
put(P("families", FAM, "devices", "d2"), { hostname: "CELULAR-CRIANCA-2", childId: "Criança 2", platform: "android", version: "0.5.0-leve", lastSeen: ts(3), internet: "cortada", protecao: "ok" });
put(P("families", FAM, "devices", "d3"), { hostname: "NOTEBOOK-QUARTO", childId: "Criança 2", platform: "windows", version: "2.3", lastSeen: ts(60 * 30), internet: "liberada", protecao: "ok" });
// corte por tempo já em andamento no celular da Criança 2 (volta sozinho em 40 min)
put(P("families", FAM, "controls", "d2"), { internet: "cortada", ate: iso(-40), updatedBy: "demo" });
put(P("families", FAM, "device_requests", "r1"), { hostname: "TABLET-CRIANCA-1", childId: "Criança 1", platform: "android", deviceId: "TABLET-CRIANCA-1" });
put(P("families", FAM, "config", "nomes"), { filhos: {}, aparelhos: {} });
put(P("families", FAM, "config", "robo"), { lastRun: ts(3), lastError: "" });
put(P("families", FAM, "config", "notificacoes"), { email: "responsavel@exemplo.com", avisoGrave: true, avisoOffline: true, resumo: "diario" });
put(P("families", FAM, "config", "sites"), { bloquearPerigosos: true, bloquearImproprios: false });

const S = [
  ["baixar-jogos-gratis.xyz", "perigoso", "Vírus ou golpe (Cloudflare)", 3, ["Criança 1"], 34],
  ["premio-free-fire-gratis.top", "perigoso", "Golpe/phishing (Google)", 2, ["Criança 2"], 60 * 22],
  ["site-adulto-exemplo.com", "improprio", "Conteúdo adulto (Cloudflare)", 1, ["Criança 2"], 95],
  ["cassino-exemplo.net", "improprio", "Conteúdo adulto (Cloudflare)", 4, ["Criança 2"], 60 * 120],
  ["youtube.com", "ok", "", 412, ["Criança 1", "Criança 2"], 3],
  ["roblox.com", "ok", "", 220, ["Criança 1"], 8],
  ["google.com", "ok", "", 180, ["Criança 1", "Criança 2"], 2],
  ["tiktok.com", "ok", "", 96, ["Criança 2"], 15],
  ["wikipedia.org", "ok", "", 14, ["Criança 1"], 60 * 3],
  ["escola-exemplo.com.br", "ok", "", 9, ["Criança 1", "Criança 2"], 60 * 6],
  ["novo-site-qualquer.net", "nao_verificado", "", 2, ["Criança 2"], 12],
];
S.forEach(([dominio, selo, motivo, acessos, filhos, min]) => put(P("families", FAM, "sites", dominio),
  { dominio, selo, motivo, acessos, filhos, ultimo: iso(min), primeiro: iso(min + 600), checkedAt: iso(min + 5),
    fonte: motivo.includes("Google") ? "google" : "cloudflare", hosts: [dominio, "cdn." + dominio] }));
put(P("families", FAM, "config", "bloqueio"), {
  dominios: ["baixar-jogos-gratis.xyz", "premio-free-fire-gratis.top"], manuais: ["tiktok.com"], permitidos: [] });

// ---- firestore falso ----
const ouvintes = new Set();
function filhosDe(path){ const n = path.split("/").length + 1; return [...store.keys()].filter(k => k.startsWith(path + "/") && k.split("/").length === n); }
function snapDoc(path){ const d = store.get(path); return { id: path.split("/").pop(), exists: () => d !== undefined, data: () => d && { ...d } }; }
function snapCol(ref){
  let docs = filhosDe(ref.path).map(snapDoc);
  for (const c of ref.cons || []) {
    if (c.t === "where" && c.op === ">=") docs = docs.filter(d => (d.data()[c.f] ?? "") >= c.v);
    if (c.t === "where" && c.op === "==") docs = docs.filter(d => d.data()[c.f] === c.v);
    if (c.t === "where" && c.op === "in") docs = docs.filter(d => c.v.includes(d.data()[c.f]));
    if (c.t === "orderBy") docs.sort((a, b) => { const x = a.data()[c.f] ?? "", y = b.data()[c.f] ?? ""; return (x < y ? -1 : x > y ? 1 : 0) * (c.dir === "desc" ? -1 : 1); });
    if (c.t === "limit") docs = docs.slice(0, c.n);
  }
  return { docs, size: docs.length, empty: !docs.length, forEach: (fn) => docs.forEach(fn) };
}
function avisar(){ ouvintes.forEach(o => setTimeout(() => o.cb(o.ref.type === "doc" ? snapDoc(o.ref.path) : snapCol(o.ref)), 0)); }

// arrayUnion / arrayRemove (usados no bloqueio manual de sites)
class OpLista { constructor(tipo, itens){ this.tipo = tipo; this.itens = itens; } }
export function arrayUnion(...itens){ return new OpLista("uniao", itens); }
export function arrayRemove(...itens){ return new OpLista("remover", itens); }
function aplicar(atual, novo){
  const r = { ...(atual || {}) };
  for (const [k, v] of Object.entries(novo)) {
    if (v instanceof OpLista) {
      const lista = Array.isArray(r[k]) ? [...r[k]] : [];
      r[k] = v.tipo === "uniao" ? [...new Set([...lista, ...v.itens])] : lista.filter(x => !v.itens.includes(x));
    } else if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Timestamp) && r[k] && typeof r[k] === "object" && !Array.isArray(r[k])) {
      r[k] = aplicar(r[k], v);
    } else r[k] = v;
  }
  return r;
}

// aparelho simulado: obedece ao corte/liberação em ~2,5 s (como o agente real, que consulta a cada 30 s)
function aparelhoObedece(path){
  const id = path.split("/").pop();
  setTimeout(() => {
    const c = store.get(path) || {}, d = store.get(P("families", FAM, "devices", id));
    if (!d) return;
    const vencido = c.ate && new Date(c.ate) <= new Date();
    put(P("families", FAM, "devices", id), { ...d, internet: c.internet === "cortada" && !vencido ? "cortada" : "liberada", lastSeen: new Timestamp(agora()) });
    avisar();
  }, 2500);
}

export function initializeApp(){ return {}; }
export function getFirestore(){ return {}; }
export function connectFirestoreEmulator(){}
export function doc(_db, ...s){ return { type: "doc", path: P(...s) }; }
export function collection(_db, ...s){ return { type: "col", path: P(...s) }; }
export function where(f, op, v){ return { t: "where", f, op, v }; }
export function orderBy(f, dir = "asc"){ return { t: "orderBy", f, dir }; }
export function limit(n){ return { t: "limit", n }; }
export function query(col, ...cons){ return { ...col, cons }; }
export function serverTimestamp(){ return new Timestamp(agora()); }
export async function getCountFromServer(ref){ const n = snapCol(ref).size; return { data: () => ({ count: n }) }; }
export async function getDoc(ref){ return snapDoc(ref.path); }
export function onSnapshot(ref, cb){ const o = { ref, cb }; ouvintes.add(o); setTimeout(() => cb(ref.type === "doc" ? snapDoc(ref.path) : snapCol(ref)), 120); return () => ouvintes.delete(o); }
export async function setDoc(ref, data, opts){
  put(ref.path, aplicar(opts && opts.merge ? store.get(ref.path) : {}, data)); avisar();
  if (ref.path.includes("/controls/")) aparelhoObedece(ref.path);
}
export async function updateDoc(ref, data){
  put(ref.path, aplicar(store.get(ref.path), data)); avisar();
  // robô simulado: aprova o aparelho em ~2 s
  if (ref.path.includes("/device_requests/") && data.approved) setTimeout(() => {
    const r = store.get(ref.path); store.delete(ref.path);
    put(P("families", FAM, "devices", "novo" + agora()), { hostname: r.hostname, childId: r.childId, platform: r.platform, version: "0.5.0", lastSeen: new Timestamp(agora()), internet: "liberada", protecao: "ok" });
    put(P("families", FAM, "config", "robo"), { lastRun: new Timestamp(agora()), lastError: "" });
    avisar();
  }, 2000);
}
export async function deleteDoc(ref){ store.delete(ref.path); avisar(); }
export async function addDoc(col, data){
  const id = "x" + agora(); put(col.path + "/" + id, { ...data });
  // ai-worker simulado: aplica a configuração em ~3 s
  if (col.path.endsWith("/settings_requests")) setTimeout(() => {
    store.delete(col.path + "/" + id);
    const f = store.get(P("families", FAM));
    put(P("families", FAM), { ...f, ai_settings: { current_provider: data.provider,
      last_update: { at: new Date().toISOString(), status: "aplicado", provider: data.provider, key_updated: !!data.apiKey } } });
    avisar();
  }, 3000);
  avisar(); return { id };
}

// ---- auth falso ----
let usuario = { uid: "demo", email: "responsavel@exemplo.com" };
const authOuvintes = new Set();
const auth = { get currentUser(){ return usuario; } };
const mudou = () => authOuvintes.forEach(cb => setTimeout(() => cb(usuario), 0));
export function getAuth(){ return auth; }
export function connectAuthEmulator(){}
export function onAuthStateChanged(_a, cb){ authOuvintes.add(cb); setTimeout(() => cb(usuario), 0); return () => authOuvintes.delete(cb); }
export async function signInWithEmailAndPassword(_a, email){ usuario = { uid: "demo", email: email || "responsavel@exemplo.com" }; try { localStorage.setItem("cp_family_id", FAM); } catch (e) {} mudou(); }
export async function createUserWithEmailAndPassword(a, e){ return signInWithEmailAndPassword(a, e); }
export async function signOut(){ usuario = null; mudou(); }
export async function sendPasswordResetEmail(){}
