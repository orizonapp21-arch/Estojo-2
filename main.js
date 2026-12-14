import { prefs, themes, history, uid, PRESETS } from "./store.js";
import { $, $$, sleep, formatDate, toast, vibrate, thumbFrom, download } from "./ui.js";
import { ImageEditor } from "./editor.js";
import { GALLERY, renderTheme } from "./themes.js";
import { Camera } from "./camera.js";
import { bt } from "./bluetooth.js";

const VERSION = "0.4.0";
const embedded = window.self !== window.top;
// Dentro de uma janela de visualização incorporada o navegador bloqueia downloads.
function saveFile(blob, name) {
  if (embedded) return toast("Download bloqueado nesta janela de visualização. No app instalado a foto vai para Downloads.");
  download(blob, name);
  toast("Foto salva em Downloads.", "ok");
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ================= Roteamento ================= */
const VIEWS = ["home", "display", "camera", "apps", "bluetooth", "settings"];
function route() {
  const name = location.hash.replace("#/", "");
  const view = VIEWS.includes(name) ? name : "home";
  $$(".view").forEach((v) => (v.hidden = v.dataset.view !== view));
  $$("[data-nav]").forEach((a) => (a.dataset.nav === view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  if (view !== "camera") stopCamera();
  if (view === "display") refreshDisplay();
  if (view === "settings") renderSettings();
  if (view === "apps") renderApps();
  if (view === "camera") renderCaseCard();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

/* ================= Prévia do estojo / tema ativo ================= */
let activeTheme = null;
async function loadActiveTheme() {
  const id = prefs.get().activeThemeId;
  activeTheme = id ? await themes.get(id).catch(() => null) : null;
  paintCases();
}
function paintCases() {
  const p = PRESETS[prefs.get().preset] || PRESETS.portrait34;
  document.documentElement.style.setProperty("--ar", `${p.w} / ${p.h}`);
  $$("[data-case-screen]").forEach((el) => {
    el.style.backgroundImage = activeTheme ? `url("${activeTheme.image}")` : "";
    if (activeTheme) el.removeAttribute("data-empty"); else el.setAttribute("data-empty", "");
  });
}

/* ================= Conexão (início + badge) ================= */
const MODE_TEXT = {
  off: { badge: "Desconectado", conn: "Desconectado" },
  sim: { badge: "Simulado", conn: "Conectado (simulação)" },
  live: { badge: "Conectado", conn: "Conectado via Bluetooth LE" },
};

function ringHtml(value, label, { dashed = false } = {}) {
  const has = value != null;
  return `<div class="ring ${dashed || !has ? "dashed" : ""}"><div class="dial">
    <svg viewBox="0 0 36 36"><circle class="track" cx="18" cy="18" r="15.9155"/><circle class="val" cx="18" cy="18" r="15.9155" stroke-dasharray="${has ? value : 0} 100"/></svg>
    <b>${has ? `${value}<small>%</small>` : "—"}</b></div><span>${label}</span></div>`;
}

function renderConnection() {
  const mode = bt.mode;
  const s = bt.state;
  const badge = $("#modeBadge");
  badge.className = "badge " + mode;
  badge.lastElementChild.textContent = MODE_TEXT[mode].badge;

  const busy = s === "scanning" || s === "connecting";
  $("#connText").textContent = busy ? (s === "scanning" ? "Procurando…" : "Conectando…") : s === "error" ? "Erro de conexão" : MODE_TEXT[mode].conn;
  $("#connDot").className = "dot " + (mode === "live" ? "on" : mode === "sim" ? "sim" : busy ? "busy" : s === "error" ? "err" : "");

  $("#deviceName").textContent = mode === "off" ? "A9 Pro" : bt.device.name || "Dispositivo sem nome";
  $("#deviceSub").textContent = { off: "Conecte o estojo para ver o estado dele aqui.", sim: "Demonstração: nenhum aparelho real está conectado e todos os valores são fictícios.", live: "Dispositivo real conectado. O protocolo do A9 Pro ainda não é conhecido: nenhum comando é enviado." }[mode];
  $("#heroTag").hidden = mode !== "sim";

  // bateria
  const tag = $("#batteryTag");
  const rings = $("#rings");
  rings.classList.remove("single");
  if (mode === "sim") {
    const b = bt.simBattery;
    rings.innerHTML = ringHtml(b.case, "Estojo") + ringHtml(b.left, "Fone E") + ringHtml(b.right, "Fone D");
    tag.textContent = "Simulado"; tag.className = "tag sim-tag";
    $("#batteryNote").textContent = "Valores fictícios de demonstração.";
  } else if (mode === "live" && bt.battery != null) {
    rings.classList.add("single");
    rings.innerHTML = ringHtml(bt.battery, "Dispositivo");
    tag.textContent = "Lido do dispositivo"; tag.className = "tag real";
    $("#batteryNote").textContent = "Serviço padrão de bateria do Bluetooth.";
  } else if (mode === "live") {
    rings.innerHTML = ringHtml(null, "Estojo") + ringHtml(null, "Fone E") + ringHtml(null, "Fone D");
    tag.textContent = "Indisponível"; tag.className = "tag muted-tag";
    $("#batteryNote").textContent = "Este dispositivo não informa a bateria pelo serviço padrão.";
  } else {
    rings.innerHTML = ringHtml(null, "Estojo") + ringHtml(null, "Fone E") + ringHtml(null, "Fone D");
    tag.textContent = "Sem dados"; tag.className = "tag muted-tag";
    $("#batteryNote").textContent = "Conecte um dispositivo ou entre no modo demonstração.";
  }

  $("#connectBtn span").textContent = mode !== "off" ? "Desconectar" : busy ? "Aguarde…" : "Conectar dispositivo";
  $("#connectBtn").disabled = busy;
  $("#manageLink").hidden = mode === "off";
  renderBluetoothView();
  renderCaseCard();
  if (!$('[data-view="apps"]').hidden) renderApps();
  if (!$('[data-view="settings"]').hidden) renderSettings();
}

/* ----- folha de conexão ----- */
const sheet = $("#sheet");
function openSheet() {
  $("#sheetText").textContent = "Escolha como conectar.";
  $("#radar").className = "radar idle";
  $("#sheetReal").disabled = !bt.supported || !bt.secure;
  $("#sheetReal").querySelector("span").textContent = !bt.supported ? "Bluetooth indisponível neste navegador" : !bt.secure ? "Bluetooth exige HTTPS" : "Procurar via Bluetooth";
  $("#sheetDemo").disabled = false;
  sheet.hidden = false;
}
const closeSheet = () => (sheet.hidden = true);
sheet.addEventListener("click", (e) => { if (e.target === sheet) closeSheet(); });
$("#sheetClose").addEventListener("click", closeSheet);

$("#sheetReal").addEventListener("click", async () => {
  $("#radar").className = "radar";
  $("#sheetText").textContent = "Abrindo a lista de dispositivos do Chrome…";
  try {
    const d = await bt.scan();
    closeSheet();
    if (d) toast("Conectado a " + (d.name || "dispositivo sem nome"), "ok");
  } catch (e) {
    closeSheet();
    toast("Não foi possível conectar: " + e.message, "error");
  }
});
$("#sheetDemo").addEventListener("click", async () => {
  $("#radar").className = "radar demo";
  $("#sheetReal").disabled = true;
  $("#sheetDemo").disabled = true;
  for (const t of ["Iniciando simulação…", "Pareando estojo simulado…", "Pronto."]) {
    $("#sheetText").textContent = t;
    await sleep(800);
  }
  bt.startDemo();
  closeSheet();
  toast("Modo demonstração ligado. Nenhum aparelho real foi conectado.");
});

function connectFlow() {
  if (bt.mode !== "off") return bt.disconnect();
  openSheet();
}
$("#connectBtn").addEventListener("click", connectFlow);
$("#scanBtn").addEventListener("click", openSheet);
$("#modeBadge").addEventListener("click", () => (bt.mode === "off" ? openSheet() : (location.hash = "#/bluetooth")));
$("#disconnectBtn").addEventListener("click", () => bt.disconnect());
bt.addEventListener("change", renderConnection);

function renderBluetoothView() {
  const mode = bt.mode;
  const banner = $("#btBanner");
  if (bt.state === "error") {
    banner.className = "mode-banner err";
    banner.textContent = "Erro: " + bt.lastError;
  } else if (mode === "live") {
    banner.className = "mode-banner live";
    banner.innerHTML = "<strong>Modo conectado.</strong> Há uma conexão Bluetooth LE real, mas nenhum comando do A9 Pro é enviado.";
  } else if (mode === "sim") {
    banner.className = "mode-banner sim";
    banner.innerHTML = "<strong>Modo demonstração.</strong> Não existe conexão real. Bateria, nome e firmware são simulados.";
  } else {
    banner.className = "mode-banner off";
    banner.innerHTML = !bt.secure ? "Bluetooth real exige HTTPS." : !bt.supported ? "Este navegador não tem Web Bluetooth (use o Chrome no Android). O modo demonstração continua disponível." : "<strong>Desconectado.</strong> Escolha Bluetooth real ou o modo demonstração.";
  }
  $("#scanBtn").hidden = mode !== "off";
  $("#scanBtn").disabled = bt.state === "scanning" || bt.state === "connecting";
  $("#disconnectBtn").hidden = mode === "off";
  const rows = [
    ["Modo", { off: "Desconectado", sim: "Demonstração (simulado)", live: "Conectado (real)" }[mode]],
    ["Web Bluetooth", bt.supported ? "Disponível" : "Indisponível"],
    ["Conexão segura", bt.secure ? "Sim (HTTPS)" : "Não"],
  ];
  if (bt.device) rows.push(["Nome", bt.device.name || "sem nome"], ["ID", bt.device.id?.slice(0, 18) || "—"]);
  if (bt.info.manufacturer) rows.push(["Fabricante", bt.info.manufacturer]);
  if (bt.info.model) rows.push(["Modelo", bt.info.model]);
  if (bt.info.firmware) rows.push(["Firmware", bt.info.firmware]);
  $("#btInfo").innerHTML = rows.map(([k, v]) => `<li><span>${k}</span><span>${esc(v)}</span></li>`).join("");
  $("#btLog").innerHTML = bt.log.map((l) => `<li><time>${new Date(l.at).toLocaleTimeString("pt-BR")}</time>${esc(l.text)}</li>`).join("");
  $("#btLogEmpty").hidden = bt.log.length > 0;
}

/* ================= Módulo 5: apps do estojo ================= */
const APPS = [
  { id: "camera", name: "Câmera remota", icon: "camera", status: "proto", route: "#/camera", desc: "Mostra a câmera do celular no display do estojo e dispara a foto pelos botões do estojo." },
  { id: "gallery", name: "Fotos no display", icon: "image", status: "concept", desc: "Passa suas fotos favoritas na tela do estojo." },
  { id: "clock", name: "Relógio", icon: "clock", status: "concept", desc: "Hora e data no display do estojo." },
  { id: "timer", name: "Cronômetro", icon: "timer", status: "concept", desc: "Cronômetro e contagem regressiva no estojo." },
];
const installing = new Set();
const isInstalled = (id) => prefs.get().installedApps.includes(id);

function renderApps() {
  const mode = bt.mode;
  $("#appsStatus").innerHTML = {
    off: `<div class="row between"><div><strong class="h">Estojo não conectado</strong><p class="muted small">Conecte para instalar apps.</p></div><button class="btn primary small" data-act="connect">Conectar</button></div>`,
    sim: `<div class="row between"><div><strong class="h">A9 Pro (simulado)</strong><p class="muted small">Instalações simuladas. Nada é gravado em aparelho real.</p></div><span class="tag sim-tag">Simulado</span></div>`,
    live: `<div class="row between"><div><strong class="h">${esc(bt.device.name || "Dispositivo")}</strong><p class="muted small">Conectado, mas a instalação real não existe: protocolo desconhecido.</p></div><span class="tag real">Real</span></div>`,
  }[mode];
  $("#appsGrid").innerHTML = APPS.map((a) => {
    const inst = isInstalled(a.id);
    const busy = installing.has(a.id);
    const status = a.status === "proto" ? `<span class="tag real">Funciona no celular</span>` : `<span class="tag muted-tag">Conceito</span>`;
    let actions;
    if (busy) actions = `<div class="progress"><i id="prog-${a.id}"></i></div>`;
    else if (mode === "off") actions = `<div class="app-actions"><button class="btn secondary" data-act="connect">${inst ? "Conectar para abrir" : "Conectar para instalar"}</button></div>`;
    else if (mode === "live") actions = `<div class="app-actions"><button class="btn secondary" disabled>Instalação indisponível</button></div>`;
    else if (inst) actions = `<div class="app-actions"><button class="btn primary" data-act="open" data-app="${a.id}">Abrir</button><button class="btn ghost" data-act="remove" data-app="${a.id}">Remover</button></div>`;
    else actions = `<div class="app-actions"><button class="btn neon" data-act="install" data-app="${a.id}">Instalar no estojo (simulação)</button></div>`;
    return `<article class="app ${inst && mode === "sim" ? "installed" : ""}">
      <div class="app-ico"><svg class="icon"><use href="#i-${a.icon}"/></svg></div>
      <div><h4>${esc(a.name)} ${inst && mode === "sim" ? '<span class="tag real">Instalado</span>' : ""}</h4><p>${esc(a.desc)}</p><div class="row" style="margin-top:8px">${status}</div></div>
      ${actions}</article>`;
  }).join("");
}
async function installApp(id) {
  installing.add(id);
  renderApps();
  for (let p = 0; p <= 100; p += 5) {
    const bar = $("#prog-" + id);
    if (bar) bar.style.width = p + "%";
    await sleep(110);
  }
  installing.delete(id);
  const cur = prefs.get().installedApps;
  prefs.set({ installedApps: [...new Set([...cur, id])] });
  renderApps();
  toast(`${APPS.find((a) => a.id === id).name} instalado (simulação).`, "ok");
}
$('[data-view="apps"]').addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const id = b.dataset.app;
  if (b.dataset.act === "connect") openSheet();
  if (b.dataset.act === "install") installApp(id);
  if (b.dataset.act === "remove") { prefs.set({ installedApps: prefs.get().installedApps.filter((x) => x !== id) }); renderApps(); toast("App removido (simulação)."); }
  if (b.dataset.act === "open") {
    const app = APPS.find((a) => a.id === id);
    if (app.route) location.hash = app.route; else toast("Este app é só um conceito e ainda não tem funções.");
  }
});

/* ================= Módulo 1: display ================= */
const editor = new ImageEditor($("#editorCanvas"));
const work = { name: "", savedId: null, dirty: false };

function renderPresetChips() {
  const cur = prefs.get().preset;
  $("#presetChips").innerHTML = Object.entries(PRESETS)
    .map(([k, p]) => `<button class="chip" data-preset="${k}" aria-pressed="${k === cur}">${p.label}</button>`).join("");
}
$("#presetChips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-preset]");
  if (!b) return;
  prefs.set({ preset: b.dataset.preset });
});
let editorPreset = null;
function applyPreset() {
  const key = prefs.get().preset;
  const p = PRESETS[key] || PRESETS.portrait34;
  if (editorPreset !== key) { editorPreset = key; editor.setAspect(p.w, p.h); if (editor.img) work.dirty = true; }
  $$(".theme-item .thumb, #galleryGrid .thumb").forEach((t) => (t.style.aspectRatio = `${p.w} / ${p.h}`));
  renderPresetChips();
  paintCases();
}
prefs.addEventListener("change", () => { applyPreset(); applyPrefsToUi(); if (!$('[data-view="display"]').hidden) renderGallery(); });

editor.addEventListener("zoom", () => ($("#zoomRange").value = editor.zoom));
editor.addEventListener("edit", () => (work.dirty = true));
$("#zoomRange").addEventListener("input", (e) => { editor.setZoom(parseFloat(e.target.value)); work.dirty = true; });
$("#resetEdit").addEventListener("click", () => editor.reset());

$("#photoInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/")) return toast("Escolha um arquivo de imagem.", "error");
  try {
    await editor.load(file);
    Object.assign(work, { name: "Foto de " + formatDate(Date.now()), savedId: null, dirty: true });
    $("#themeMsg").textContent = "Foto carregada. Ajuste e toque em Aplicar tema.";
  } catch {
    toast("Não consegui abrir essa imagem.", "error");
  }
});

function renderGallery() {
  const p = PRESETS[prefs.get().preset];
  $("#galleryGrid").innerHTML = GALLERY.map((g) => {
    const url = renderTheme(g, 120, Math.round((120 * p.h) / p.w));
    return `<div class="theme-item"><button class="thumb" data-gallery="${g.id}" style="background-image:url('${url}');aspect-ratio:${p.w} / ${p.h}" aria-label="${esc(g.name)}"></button><span>${esc(g.name)}</span></div>`;
  }).join("");
}
$("#galleryGrid").addEventListener("click", async (e) => {
  const b = e.target.closest("[data-gallery]");
  if (!b) return;
  const def = GALLERY.find((g) => g.id === b.dataset.gallery);
  await editor.load(renderTheme(def, editor.W, editor.H));
  Object.assign(work, { name: def.name, savedId: null, dirty: true });
  $("#themeMsg").textContent = `Tema "${def.name}" carregado. Toque em Aplicar tema.`;
});

async function persistCurrent() {
  if (!editor.img) { toast("Escolha uma foto ou um tema antes.", "error"); return null; }
  if (work.savedId && !work.dirty) return themes.get(work.savedId);
  const rec = { id: uid(), name: work.name || "Tema", image: editor.export(), thumb: thumbFrom(editor.c), preset: prefs.get().preset, createdAt: Date.now() };
  await themes.put(rec);
  Object.assign(work, { savedId: rec.id, dirty: false });
  return rec;
}
$("#saveThemeBtn").addEventListener("click", async () => {
  try {
    const rec = await persistCurrent();
    if (rec) { toast("Tema salvo em Meus temas.", "ok"); await renderSaved(); }
  } catch { toast("Não foi possível salvar (armazenamento cheio?).", "error"); }
});
$("#applyThemeBtn").addEventListener("click", async () => {
  try {
    const rec = await persistCurrent();
    if (rec) await applyTheme(rec);
  } catch { toast("Não foi possível aplicar o tema.", "error"); }
});

async function applyTheme(rec) {
  prefs.set({ activeThemeId: rec.id });
  activeTheme = rec;
  paintCases();
  await history.put({ id: uid(), themeId: rec.id, name: rec.name, thumb: rec.thumb, createdAt: Date.now(), target: "preview" });
  $("#themeMsg").textContent = "Tema aplicado na prévia do app. Não foi enviado ao estojo: o protocolo do A9 Pro ainda não é conhecido.";
  toast("Tema aplicado na prévia do app.", "ok");
  await Promise.all([renderSaved(), renderHistory()]);
}

async function renderSaved() {
  const list = await themes.all();
  const active = prefs.get().activeThemeId;
  const p = PRESETS[prefs.get().preset];
  $("#savedEmpty").hidden = list.length > 0;
  $("#savedGrid").innerHTML = list.map((t) => `
    <div class="theme-item">
      <button class="thumb ${t.id === active ? "active" : ""}" data-open="${t.id}" style="background-image:url('${t.thumb}');aspect-ratio:${p.w} / ${p.h}" aria-label="Abrir ${esc(t.name)}"></button>
      <span>${esc(t.name)}</span>
      <div class="theme-actions"><button class="btn secondary" data-apply="${t.id}">Aplicar</button><button class="btn secondary" data-del="${t.id}" aria-label="Excluir ${esc(t.name)}">✕</button></div>
    </div>`).join("");
}
$("#savedGrid").addEventListener("click", async (e) => {
  const open = e.target.closest("[data-open]"), apply = e.target.closest("[data-apply]"), del = e.target.closest("[data-del]");
  if (open) {
    const t = await themes.get(open.dataset.open);
    await editor.load(t.image);
    Object.assign(work, { name: t.name, savedId: t.id, dirty: false });
  } else if (apply) {
    await applyTheme(await themes.get(apply.dataset.apply));
  } else if (del) {
    const id = del.dataset.del;
    await themes.remove(id);
    if (prefs.get().activeThemeId === id) { prefs.set({ activeThemeId: null }); activeTheme = null; paintCases(); }
    if (work.savedId === id) work.savedId = null;
    await renderSaved();
    toast("Tema excluído.");
  }
});

async function renderHistory() {
  const list = (await history.all()).slice(0, 30);
  $("#historyEmpty").hidden = list.length > 0;
  $("#clearHistory").hidden = list.length === 0;
  $("#historyList").innerHTML = list.map((h) => `
    <li><img src="${h.thumb}" alt=""><div><strong>${esc(h.name)}</strong><small>${formatDate(h.createdAt)} · só na prévia do app</small></div></li>`).join("");
}
$("#clearHistory").addEventListener("click", async () => { await history.clear(); renderHistory(); });

async function refreshDisplay() {
  applyPreset();
  renderGallery();
  await Promise.all([renderSaved(), renderHistory()]);
  if (!editor.img && activeTheme) {
    await editor.load(activeTheme.image);
    Object.assign(work, { name: activeTheme.name, savedId: activeTheme.id, dirty: false });
  }
}

/* ================= Módulo 2: câmera ================= */
const cam = new Camera($("#camVideo"));
const photos = [];
let counting = null; // token de cancelamento do temporizador
const TIMERS = [0, 3, 5, 10];

function renderTimerChips() {
  const cur = prefs.get().timer;
  $("#timerChips").innerHTML = TIMERS.map((t) => `<button class="chip" data-timer="${t}" aria-pressed="${t === cur}">${t === 0 ? "Sem timer" : t + " s"}</button>`).join("");
  $("#simTimerLabel").textContent = cur === 0 ? "Sem timer" : cur + " s";
  renderHud?.();
}
$("#timerChips").addEventListener("click", (e) => {
  const b = e.target.closest("[data-timer]");
  if (b) prefs.set({ timer: Number(b.dataset.timer) });
});

function renderCaseCard() {
  const unlocked = bt.mode === "sim" && isInstalled("camera");
  $("#caseCard").classList.toggle("locked", !unlocked);
  $("#caseInstallBtn").hidden = unlocked;
  $("#caseHint").textContent = unlocked
    ? "O app Câmera remota (simulado) está instalado. Estes botões imitam o estojo; o estojo real ainda não controla o app."
    : bt.mode === "live"
      ? "Dispositivo real conectado, mas a instalação de apps no estojo não existe: protocolo desconhecido."
      : "Para ver a prévia no estojo, conecte (modo demonstração) e instale o app Câmera remota.";
  $("#caseInstallBtn").hidden = unlocked || bt.mode === "live";
  syncCaseVideo();
}
function syncCaseVideo() {
  const v = $("#caseVideo");
  const show = bt.mode === "sim" && isInstalled("camera") && cam.active;
  v.srcObject = show ? cam.stream : null;
  if (show) v.play().catch(() => {});
  $(".cam-screen").classList.toggle("on", show);
  $("#caseOff").textContent = cam.active ? "Aguardando app" : "Câmera desligada";
}
function renderHud() {
  const t = prefs.get().timer;
  $("#hudFacing").textContent = cam.facing === "environment" ? "TRASEIRA" : "FRONTAL";
  $("#hudTimer").textContent = t ? t + " S" : "SEM TIMER";
  $("#camHud").hidden = !cam.active;
}

function setCamUi(on, msg) {
  $("#camHud").hidden = !on;
  renderHud();
  syncCaseVideo();
  $("#camEmpty").hidden = on;
  $("#camToggle").textContent = on ? "Desligar câmera" : "Ligar câmera";
  if (msg) $("#camMsg").textContent = msg;
}
async function startCamera() {
  try {
    await cam.start();
    setCamUi(true, cam.facing === "environment" ? "Câmera traseira ligada." : "Câmera frontal ligada.");
  } catch (e) {
    setCamUi(false, e.message);
    toast(e.message, "error");
  }
}
function stopCamera() {
  cancelCountdown();
  if (cam.active) { cam.stop(); setCamUi(false, "Câmera desligada."); }
}
$("#camToggle").addEventListener("click", () => (cam.active ? stopCamera() : startCamera()));
async function flipCamera() {
  if (!cam.active) return toast("Ligue a câmera primeiro.");
  await cam.flip().then(() => setCamUi(true, cam.facing === "environment" ? "Câmera traseira ligada." : "Câmera frontal ligada.")).catch((e) => toast(e.message, "error"));
}
$("#camFlip").addEventListener("click", flipCamera);

function cancelCountdown() {
  if (counting) counting.cancelled = true;
  counting = null;
  $("#countdown").hidden = true;
  $("#shutterBtn").classList.remove("counting");
}

async function shoot() {
  if (counting) { cancelCountdown(); return toast("Temporizador cancelado."); }
  if (!cam.active) return toast("Ligue a câmera antes de tirar a foto.", "error");
  const seconds = prefs.get().timer;
  if (seconds > 0) {
    const token = (counting = { cancelled: false });
    $("#shutterBtn").classList.add("counting");
    for (let n = seconds; n > 0; n--) {
      const el = $("#countdown");
      el.textContent = n;
      el.hidden = false;
      // reinicia a animação a cada segundo
      el.style.animation = "none"; void el.offsetWidth; el.style.animation = "";
      if (prefs.get().haptics) vibrate(40);
      await sleep(1000);
      if (token.cancelled) return;
    }
    cancelCountdown();
  }
  const blob = await cam.capture();
  if (!blob) return toast("Não foi possível capturar a imagem.", "error");
  const f = $("#flash");
  f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
  if (prefs.get().haptics) vibrate(80);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15).replace("T", "-");
  const photo = addPhoto(blob, `A9-${stamp}.jpg`);
  if (prefs.get().autoSavePhotos) saveFile(blob, photo.name);
  else toast("Foto capturada. Toque em Salvar.", "ok");
}
$("#shutterBtn").addEventListener("click", shoot);

function addPhoto(blob, name) {
  const photo = { blob, name, url: URL.createObjectURL(blob) };
  photos.unshift(photo);
  while (photos.length > 12) URL.revokeObjectURL(photos.pop().url);
  renderPhotos();
  return photo;
}
$("#sysCam").addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  e.target.value = "";
  if (!f) return;
  const p = addPhoto(f, f.name || "A9-foto.jpg");
  toast("Foto adicionada.", "ok");
  if (prefs.get().autoSavePhotos) saveFile(p.blob, p.name);
});

function renderPhotos() {
  $("#photosEmpty").hidden = photos.length > 0;
  const canShare = !!navigator.canShare;
  $("#photoStrip").innerHTML = photos.map((p, i) => `
    <div class="photo"><img src="${p.url}" alt="Foto ${esc(p.name)}">
      <div class="theme-actions"><button class="btn secondary" data-save="${i}" aria-label="Salvar foto">Salvar</button>${canShare ? `<button class="btn secondary" data-share="${i}" aria-label="Compartilhar foto">Enviar</button>` : ""}</div>
    </div>`).join("");
}
$("#photoStrip").addEventListener("click", async (e) => {
  const s = e.target.closest("[data-save]"), sh = e.target.closest("[data-share]");
  if (s) { const p = photos[+s.dataset.save]; saveFile(p.blob, p.name); }
  if (sh) {
    const p = photos[+sh.dataset.share];
    const file = new File([p.blob], p.name, { type: "image/jpeg" });
    try {
      if (!navigator.canShare({ files: [file] })) throw new Error("sem suporte");
      await navigator.share({ files: [file], title: "Foto A9 Smart Control" });
    } catch (err) {
      if (err.name !== "AbortError") toast("Não consegui abrir o compartilhamento. Use Salvar.", "error");
    }
  }
});

// Simulação do controle pelo estojo (apenas botões na tela)
$("#simShoot").addEventListener("click", shoot);
$("#simFlip").addEventListener("click", flipCamera);
$("#simTimer").addEventListener("click", () => {
  const next = TIMERS[(TIMERS.indexOf(prefs.get().timer) + 1) % TIMERS.length];
  prefs.set({ timer: next });
});
document.addEventListener("visibilitychange", () => { if (document.hidden) stopCamera(); });

/* ================= Módulo 4: configurações ================= */
let installEvent = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
  $$("[data-install]").forEach((b) => (b.hidden = false));
  $("#installCard").hidden = false;
});
window.addEventListener("appinstalled", () => {
  installEvent = null;
  $$("[data-install]").forEach((b) => (b.hidden = true));
  $("#installCard").hidden = true;
  toast("App instalado.", "ok");
});
$$("[data-install]").forEach((b) => b.addEventListener("click", async () => {
  if (!installEvent) return;
  installEvent.prompt();
  await installEvent.userChoice.catch(() => {});
  installEvent = null;
  b.hidden = true;
  $("#installCard").hidden = true;
}));

const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

async function renderSettings() {
  const live = bt.mode === "live";
  const sim = bt.mode === "sim";
  const kv = (rows) => rows.map(([k, v]) => `<li><span>${k}</span><span>${esc(v)}</span></li>`).join("");
  $("#settingsDevice").innerHTML = kv([
    ["Modo", live ? "Conectado (real)" : sim ? "Demonstração (simulado)" : "Desconectado"],
    ["Nome", bt.device ? bt.device.name || "sem nome" : "—"],
    ["Conexão", live ? "Bluetooth LE ativo" : sim ? "Nenhuma (simulada)" : "Nenhuma"],
    ["Bateria", live && bt.battery != null ? bt.battery + "% (lida do dispositivo)" : sim ? "Simulada" : "—"],
    ["Apps instalados", sim || prefs.get().installedApps.length ? prefs.get().installedApps.length + " (simulação)" : "0"],
    ["Fabricante", bt.info.manufacturer || "—"],
    ["Firmware", bt.info.firmware || "—"],
    ["Envio de temas ao estojo", "Indisponível"],
  ]);
  const [t, h] = await Promise.all([themes.all(), history.all()]);
  $("#settingsData").innerHTML = kv([["Temas salvos", t.length], ["Itens no histórico", h.length]]);
  $("#settingsApp").innerHTML = kv([
    ["Versão", VERSION],
    ["Instalado como app", standalone() ? "Sim" : "Não"],
    ["Funciona offline", "serviceWorker" in navigator && navigator.serviceWorker.controller ? "Sim" : "Após o primeiro carregamento"],
  ]);
}
function applyPrefsToUi() {
  const p = prefs.get();
  document.documentElement.dataset.motion = p.reduceMotion ? "reduced" : "";
  $("#prefMotion").checked = p.reduceMotion;
  $("#prefHaptics").checked = p.haptics;
  $("#prefAutoSave").checked = p.autoSavePhotos;
  $("#prefPreset").value = p.preset;
  $("#autoSaveNote").textContent = p.autoSavePhotos ? "Download automático ligado" : "Download automático desligado";
  renderTimerChips();
}
$("#prefPreset").innerHTML = Object.entries(PRESETS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join("");
$("#prefPreset").addEventListener("change", (e) => prefs.set({ preset: e.target.value }));
$("#prefMotion").addEventListener("change", (e) => prefs.set({ reduceMotion: e.target.checked }));
$("#prefHaptics").addEventListener("change", (e) => prefs.set({ haptics: e.target.checked }));
$("#prefAutoSave").addEventListener("change", (e) => prefs.set({ autoSavePhotos: e.target.checked }));
$("#resetPrefs").addEventListener("click", () => { prefs.reset(); toast("Preferências restauradas."); });
$("#clearThemes").addEventListener("click", async () => {
  if (!confirm("Apagar todos os temas e o histórico deste aparelho?")) return;
  await Promise.all([themes.clear(), history.clear()]);
  prefs.set({ activeThemeId: null });
  activeTheme = null;
  paintCases();
  renderSettings();
  toast("Temas apagados.");
});

/* ================= Início ================= */
applyPrefsToUi();
renderPresetChips();
renderConnection();
loadActiveTheme().finally(route);
if (!location.hash) location.hash = "#/home";

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
