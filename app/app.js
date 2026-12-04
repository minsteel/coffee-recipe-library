import {
  TASTE_LABEL, STRENGTH_LABEL, ROAST_LABEL, effectiveCondition, eligibleBeans, scoreBean,
  pickRecipes, buildRecipe, getAdjust, adjKey, recordRating, recipeLeaderboard, daysSince, deleteBrew,
} from "./engine.js";

// 산미·단맛 5단계 평가 (세기와 '좋고 나쁨'을 분리)
const TASTE5 = [["low", "부족"], ["slightly_low", "약함"], ["ok", "적당"], ["strong_good", "강함·좋음"], ["high", "과함"]];
const TASTE5_LABEL = Object.fromEntries(TASTE5);

function grindLine(b) {
  const isComandante = /코만단테|comandante/i.test(b.grinderName || "");
  return `<div class="grind"><b>분쇄</b> ${b.grind_clicks}${esc(b.grind_unit || "클릭")}${b.grinderName ? ` (${esc(b.grinderName)})` : ""}
    ${isComandante ? "" : ` · 코만단테 약 ${b.grind_ref_clicks}클릭`} · ${b.grind_um}µm<br><span class="muted">${esc(b.grind_label || "")}</span></div>`;
}
import { translateNotes, translateOrigin } from "./beanParse.js";

const STORE = "coffee.v1";
const LIB_CACHE = "coffee.library";
const view = document.getElementById("view");
const title = document.getElementById("title");

// ---------- 상태 ----------
const defaultState = () => ({
  beans: [],
  history: [],
  recipeStats: {},
  adjust: {},
  settings: { umPerClick: 4.545, defaultDripper: "A27" },
  lastCond: { mode: "hot", sleep: "normal", stomach: "ok", taste: 0, strength: "normal", time: "long", dripper: "A27" },
});
let state = load();
let library = null;
let session = null; // 진행 중인 추천/추출

function load() {
  try { return { ...defaultState(), ...JSON.parse(localStorage.getItem(STORE) || "{}") }; }
  catch { return defaultState(); }
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) { alert("저장 실패: " + e.message); }
}
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const today = () => new Date().toISOString().slice(0, 10);

async function loadLibrary(force = false) {
  try {
    const res = await fetch("../library.json", { cache: force ? "reload" : "no-cache" });
    if (!res.ok) throw new Error(res.status);
    library = await res.json();
    localStorage.setItem(LIB_CACHE, JSON.stringify(library));
  } catch {
    const cached = localStorage.getItem(LIB_CACHE);
    library = cached ? JSON.parse(cached) : { recipes: [], equipment: { drippers: {} } };
  }
}
const dripperName = id => state.equipment?.drippers.find(d => d.id === id)?.name || library?.equipment?.drippers?.[id]?.name || id;
const getDripper = id => state.equipment.drippers.find(d => d.id === id) || state.equipment.drippers[0];
const getGrinder = id => state.equipment.grinders.find(g => g.id === id)
  || state.equipment.grinders.find(g => g.id === state.equipment.activeGrinder) || state.equipment.grinders[0];

// ---------- 공통 UI ----------
function seg(name, options, value) {
  return `<div class="seg" data-seg="${name}">${options.map(([v, l]) =>
    `<button type="button" data-v="${esc(v)}" class="${String(v) === String(value) ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
}
function bindSeg(root, onChange) {
  root.querySelectorAll("[data-seg]").forEach(g => g.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    g.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
    onChange(g.dataset.seg, b.dataset.v);
  }));
}
function setTab(tab) {
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  stopTimer();
  ({ today: renderToday, beans: renderBeans, history: renderHistory, settings: renderSettings })[tab]();
  window.scrollTo(0, 0);
}
document.getElementById("tabs").addEventListener("click", e => {
  const b = e.target.closest("button"); if (b) setTab(b.dataset.tab);
});

// ---------- 오늘 ----------
function renderToday() {
  title.textContent = "오늘의 드립";
  const c = state.lastCond;
  const drippers = state.equipment.drippers.map(d => [d.id, d.name]);
  const grinders = state.equipment.grinders.map(g => [g.id, g.name]);
  if (!c.grinder || !state.equipment.grinders.some(g => g.id === c.grinder)) c.grinder = state.equipment.activeGrinder;
  if (!state.beans.length) {
    view.innerHTML = `<div class="card"><h2>원두를 먼저 등록해주세요</h2>
      <p class="muted">이름·배전도·로스팅일만 넣으면 돼요.</p>
      <button class="btn" id="goBeans">원두 추가하기</button></div>`;
    document.getElementById("goBeans").onclick = () => { setTab("beans"); editBean(); };
    return;
  }
  if (c.beanId && !state.beans.some(b => b.id === c.beanId)) c.beanId = "";
  view.innerHTML = `${backupBanner()}
  <div class="card">
    <h3>원두</h3>
    <select id="beanPick">
      <option value="">✨ 컨디션에 맞게 추천받기</option>
      ${state.beans.map(b => `<option value="${b.id}" ${b.id === c.beanId ? "selected" : ""}>${esc(b.name)} · ${ROAST_LABEL[b.roast]}${b.remaining_g !== "" && b.remaining_g != null ? ` · ${b.remaining_g}g` : ""}</option>`).join("")}
    </select>
    <div class="muted" id="beanPickInfo" style="margin-top:6px">${c.beanId ? "고른 원두로 오늘 컨디션에 맞는 레시피를 추천해요." : "등록한 원두 중에서 골라줘요."}</div>
    <h3>핫 / 아이스</h3>${seg("mode", [["hot", "🔥 핫"], ["iced", "🧊 아이스"]], c.mode)}
    <h3>오늘 맛 방향</h3>
    <input type="range" min="-2" max="2" step="1" id="taste" value="${c.taste}">
    <div class="row between muted"><span>산미</span><span id="tasteLbl">${TASTE_LABEL[c.taste]}</span><span>단맛</span></div>
    <h3>농도</h3>${seg("strength", Object.entries(STRENGTH_LABEL), c.strength)}
    <h3>수면 / 피로</h3>${seg("sleep", [["good", "개운"], ["normal", "보통"], ["tired", "피곤"]], c.sleep)}
    <h3>속 상태</h3>${seg("stomach", [["ok", "편안"], ["sensitive", "예민"]], c.stomach)}
    <h3>시간 여유</h3>${seg("time", [["short", "5분"], ["long", "여유"]], c.time)}
    <h3>드리퍼</h3>${seg("dripper", drippers, c.dripper)}
    ${grinders.length > 1 ? `<h3>그라인더</h3>${seg("grinder", grinders, c.grinder)}` : ""}
    <button class="btn" id="recommend">추천 받기</button>
  </div>`;
  bindSeg(view, (k, v) => { state.lastCond[k] = v; save(); });
  const t = document.getElementById("taste");
  t.oninput = () => { state.lastCond.taste = Number(t.value); document.getElementById("tasteLbl").textContent = TASTE_LABEL[t.value]; save(); };
  const pick = document.getElementById("beanPick");
  pick.onchange = () => {
    state.lastCond.beanId = pick.value; save();
    document.getElementById("beanPickInfo").textContent = pick.value ? "고른 원두로 오늘 컨디션에 맞는 레시피를 추천해요." : "등록한 원두 중에서 골라줘요.";
  };
  document.getElementById("recommend").onclick = recommend;
  bindBackupBanner();
}

function recommend() {
  const cond = effectiveCondition({ ...state.lastCond, taste: Number(state.lastCond.taste) });
  const chosen = state.beans.find(b => b.id === cond.beanId);
  const beans = chosen ? [chosen] : eligibleBeans(state.beans, cond);
  const options = [];
  for (const bean of beans) {
    const { score, reasons, lastBrewed } = scoreBean(bean, cond, state);
    const picks = pickRecipes(library, bean, getDripper(cond.dripper), cond, state);
    if (picks.main) options.push({ bean, score: score + picks.main.score, reasons, picks, lastBrewed });
  }
  // 점수가 같으면 가장 오래 안 마신 원두 먼저 (등록 순서로 늘 같은 원두가 나오지 않게)
  options.sort((a, b) => (b.score - a.score) || a.lastBrewed.localeCompare(b.lastBrewed));
  if (!options.length) {
    view.innerHTML = `<div class="card warn notice">${chosen
      ? `'${esc(chosen.name)}'(${ROAST_LABEL[chosen.roast]})에 맞는 레시피가 이 드리퍼·${cond.mode === "iced" ? "아이스" : "핫"} 조합에는 없어요. 드리퍼나 핫/아이스를 바꿔보세요.`
      : "조건에 맞는 원두·레시피가 없어요. 원두 남은 양이나 드리퍼를 확인해주세요."}</div>
      <button class="btn ghost" id="back">돌아가기</button>`;
    document.getElementById("back").onclick = renderToday;
    return;
  }
  const best = options[0];
  const altBean = options[1];
  const dripper = getDripper(cond.dripper), grinder = getGrinder(cond.grinder);
  const make = (bean, pick) => buildRecipe(pick.recipe, bean, dripper, cond, grinder,
    getAdjust(state, adjKey(bean.id, pick.recipe.id, dripper.id)));
  const cards = [
    { label: "추천", bean: best.bean, pick: best.picks.main, reasons: best.reasons },
  ];
  if (best.picks.alt) cards.push({ label: best.picks.explore ? "오늘의 실험" : "다른 레시피", bean: best.bean, pick: best.picks.alt, reasons: [] });
  if (altBean) cards.push({ label: "다른 원두", bean: altBean.bean, pick: altBean.picks.main, reasons: altBean.reasons });
  session = { cond, cards: cards.map(x => ({ ...x, built: make(x.bean, x.pick) })) };
  const notes = [];
  if (chosen) {
    notes.push(`직접 고른 원두(${chosen.name})로 오늘 컨디션에 맞는 레시피를 골랐어요.`);
    const dose = cond.mode === "iced" ? 18 : 15;
    if (chosen.remaining_g !== "" && chosen.remaining_g != null && Number(chosen.remaining_g) < dose) notes.push(`남은 양이 ${chosen.remaining_g}g이라 1잔(${dose}g)에 부족할 수 있어요.`);
  }
  if (cond.stomach === "sensitive") notes.push("속이 예민하다고 해서 단맛 쪽으로 1칸, 온도 2°C 낮췄어요.");
  if (cond.taste !== Number(state.lastCond.taste) && cond.stomach !== "sensitive") notes.push("맛 방향을 보정했어요.");
  const alt = speedHint(cond, dripper);
  view.innerHTML = `${notes.map(n => `<div class="notice">${esc(n)}</div>`).join("")}
    ${alt ? `<div class="notice">${esc(alt.text)} <button class="btn small" id="switchDripper" style="margin-left:6px">${esc(alt.dripper.name)}로 바꾸기</button></div>` : ""}
    ${session.cards.map((x, i) => recipeCard(x, i)).join("")}
    <button class="btn ghost" id="back">조건 다시 고르기</button>`;
  view.querySelectorAll("[data-brew]").forEach(b => b.onclick = () => startBrew(Number(b.dataset.brew)));
  document.getElementById("back").onclick = renderToday;
  const sw = document.getElementById("switchDripper");
  if (sw) sw.onclick = () => { state.lastCond.dripper = alt.dripper.id; save(); recommend(); };
}

// 오늘 맛 방향과 드리퍼 속도가 어긋나면, 가진 드리퍼 중 더 맞는 걸 한 줄로 제안
function speedHint(cond, current) {
  const want = cond.taste < 0 ? "fast" : cond.taste > 0 ? "slow" : null;
  if (!want || current.speed === want) return null;
  const cand = state.equipment.drippers.find(d => d.id !== current.id && d.speed === want);
  if (!cand) return null;
  return { dripper: cand, text: want === "fast"
    ? `산미를 살리려면 물이 빨리 빠지는 ${cand.name}도 잘 맞아요.`
    : `단맛·바디를 원하면 물이 천천히 빠지는 ${cand.name}도 잘 맞아요.` };
}

const beanById = id => state.beans.find(b => b.id === id);
const PROCESS_LABEL = { washed: "워시드", natural: "내추럴", honey: "허니", other: "기타 가공" };

// 원두 이름 위에 로스터리, 아래에 배전도·로스팅일·원산지(구성)·가공·향미 노트
function beanHeader(bean, compact = false) {
  const age = daysSince(bean.roastDate);
  const line1 = [ROAST_LABEL[bean.roast], bean.type === "blend" ? "블렌드" : null,
    age !== null ? `로스팅 ${age}일차` : null,
    bean.remaining_g !== "" && bean.remaining_g != null ? `남은 양 ${bean.remaining_g}g` : null].filter(Boolean);
  const line2 = [bean.origin, PROCESS_LABEL[bean.process]].filter(Boolean);
  return `${bean.roaster ? `<div class="roaster">${esc(bean.roaster)}</div>` : ""}
    <h2>${esc(bean.name)}</h2>
    <div class="muted">${line1.map(esc).join(" · ")}</div>
    ${line2.length ? `<div class="muted">${line2.map(esc).join(" · ")}</div>` : ""}
    ${bean.notes && !compact ? `<div class="notes">🍒 ${esc(bean.notes)}</div>` : ""}`;
}

function recipeCard(x, i) {
  const b = x.built, bean = x.bean, stats = x.pick.stats;
  const age = daysSince(bean.roastDate);
  const isNew = x.pick.recipe.status === "candidate";
  return `<div class="card">
    <div class="row between"><span class="pill ${i === 0 ? "new" : ""}">${esc(x.label)}</span>
      <span class="muted">${stats.n ? `내 평가 ${(stats.sum / stats.n).toFixed(1)}★ · ${stats.n}회` : "아직 평가 없음"}</span></div>
    ${beanHeader(bean)}
    <h3>${esc(b.name)} ${isNew ? '<span class="pill new">새 후보</span>' : ""}</h3>
    ${x.pick.match ? `<div class="notice">☕ ${esc(b.roasterName)} ${x.pick.match === "bean" ? "이 원두 전용" : x.pick.match === "process" ? `${PROCESS_LABEL[bean.process] || ""} 원두용` : "로스터"} 추천 레시피${b.grindEstimated ? " · 분쇄는 원문에 수치가 없어 추정값" : ""}</div>` : b.roasterName ? `<div class="muted">${esc(b.roasterName)} 공유 레시피</div>` : ""}
    ${statsGrid(b)}
    ${x.reasons.length ? `<div class="muted">${x.reasons.slice(0, 3).map(esc).join(" · ")}</div>` : ""}
    <details class="pour-plan"><summary>단계별 붓는 방법 보기</summary>${stepList(b)}</details>
    <button class="btn" data-brew="${i}">이걸로 내리기</button>
  </div>`;
}

// 단계 목록: 시간·물량 + 붓는 방법
const stepLabel = k => (k === 0 ? "뜸" : `${k}차`);
function stepList(b, id) {
  return `<ul class="steps"${id ? ` id="${id}"` : ""}>${b.pours.map((p, k) => `<li data-k="${k}">
      <div class="step-top"><span>${mmss(p.t_s)} · ${stepLabel(k)} · ${esc(p.guide?.name || "")}</span>
      <span>+${p.amount_g}g → <b>${p.cumulative_g}g</b></span></div>
      ${p.guide ? `<div class="step-how">${esc(p.guide.pace)}<br>${p.guide.how.map(esc).join("<br>")}</div>` : ""}</li>`).join("")}
    <li><div class="step-top"><span>${mmss(b.targetTime_s)} · 추출 완료 목표</span></div>${b.finish ? `<div class="step-how">${esc(b.finish)}</div>` : ""}</li></ul>`;
}
// 타이머 화면 상단: 지금 붓는 단계의 방법을 크게
function howtoBox(p, k) {
  if (!p?.guide) return "";
  return `<div class="howto-title">${stepLabel(k)} · ${esc(p.guide.name)} → ${p.cumulative_g}g</div>
    <div class="howto-pace">${esc(p.guide.pace)}</div>
    <ul>${p.guide.how.map(t => `<li>${esc(t)}</li>`).join("")}</ul>`;
}

function statsGrid(b) {
  return `<div class="stats">
    <div><b>${b.dose_g}g</b><small>원두</small></div>
    <div><b>${b.water_g}g</b><small>물${b.ice_g ? ` +얼음 ${b.ice_g}` : ""}</small></div>
    <div><b>${b.temp_c}°</b><small>온도</small></div>
    <div><b>${b.grind_clicks}</b><small>${esc(b.grind_unit || "클릭")} (${b.grind_um}µm)</small></div>
  </div>
  ${grindLine(b)}
  ${b.grindEstimated ? '<div class="muted">⚠ 분쇄 추정값 — 처음엔 추출 시간을 보고 조정하세요</div>' : ""}
  ${b.poursEstimated ? '<div class="muted">⚠ 붓는 시간·양은 임시 배분 — 총 물량·온도·분쇄·목표 시간은 원문 값</div>' : ""}
  <div class="muted">${TASTE_LABEL[b.taste]} · ${STRENGTH_LABEL[b.strength]} · 목표 ${mmss(b.targetTime_s)} · ${esc(dripperName(b.dripperId))}${b.grinderName ? ` · ${esc(b.grinderName)}` : ""}</div>`;
}

// ---------- 알림음 ----------
// iOS는 사용자 터치 안에서 오디오를 깨워야 소리가 나므로 시작 버튼에서 unlock
let audioCtx = null;
function unlockAudio() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    beep([{ f: 440, d: 0.01, v: 0.001 }]); // 무음에 가까운 재생으로 깨우기
  } catch {}
}
function beep(notes) {
  if (!audioCtx || state.settings.sound === false) return;
  let at = audioCtx.currentTime + 0.02;
  for (const { f, d, v = 0.35, gap = 0.08 } of notes) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(v, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + d);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(at); osc.stop(at + d + 0.02);
    at += d + gap;
  }
}
const SOUNDS = {
  pre: [{ f: 660, d: 0.12 }],                                  // 5초 전: 짧게 한 번
  pour: [{ f: 880, d: 0.18 }, { f: 880, d: 0.35 }],            // 붓기: 두 번
  done: [{ f: 988, d: 0.2 }, { f: 784, d: 0.2 }, { f: 659, d: 0.45 }], // 완료 목표
};
// 추출 레시피 → 시간순 알림 목록
function alertSchedule(built) {
  const ev = [];
  built.pours.forEach((p, k) => {
    if (k > 0 && p.t_s >= 5) ev.push({ t: p.t_s - 5, kind: "pre" });
    ev.push({ t: p.t_s, kind: "pour" });
  });
  ev.push({ t: built.targetTime_s, kind: "done" });
  return ev.sort((a, b) => a.t - b.t);
}
let alerts = [], alertIdx = 0;
function resetAlerts(sec = 0) {
  alerts = alertSchedule(session.active.built);
  alertIdx = alerts.findIndex(e => e.t >= sec);
  if (alertIdx < 0) alertIdx = alerts.length;
}
function checkAlerts(sec) {
  let fired = null;
  while (alertIdx < alerts.length && sec >= alerts[alertIdx].t) fired = alerts[alertIdx++];
  if (fired) beep(SOUNDS[fired.kind]); // 여러 개가 겹치면 가장 최근 것 하나만
}

// ---------- 추출 / 타이머 ----------
let timer = null, t0 = 0, elapsed = 0, wakeLock = null;
function stopTimer() {
  if (timer) cancelAnimationFrame(timer);
  timer = null;
  wakeLock?.release?.().catch(() => {}); wakeLock = null;
}

function startBrew(i) {
  const x = session.cards[i];
  const b = x.built;
  session.active = x;
  elapsed = 0;
  title.textContent = b.name;
  view.innerHTML = `<div class="card">
    ${beanHeader(x.bean, true)}
    ${statsGrid(b)}
    ${b.ice_g ? `<div class="notice">서버에 얼음 ${b.ice_g}g을 먼저 담아주세요.</div>` : ""}
    <div class="timer" id="clock">0:00</div>
    <div class="next" id="next"></div>
    <div class="row"><button class="btn" id="startBtn">시작</button><button class="btn ghost" id="resetBtn">리셋</button></div>
    <button class="btn ghost small" id="soundBtn" style="margin-top:8px"></button>
    <span class="muted" style="margin-left:6px">5초 전 '띵', 부을 때 '띵띵'</span>
    <div class="howto" id="howto"></div>
    ${stepList(b, "steps")}
    <button class="btn" id="doneBtn">추출 완료 · 평가하기</button>
  </div>`;
  const startBtn = document.getElementById("startBtn");
  const soundBtn = document.getElementById("soundBtn");
  const paintSound = () => { soundBtn.textContent = state.settings.sound === false ? "🔕 소리 꺼짐" : "🔔 소리 켜짐"; };
  soundBtn.onclick = () => { state.settings.sound = state.settings.sound === false; save(); paintSound(); if (state.settings.sound) { unlockAudio(); beep(SOUNDS.pre); } };
  paintSound();
  resetAlerts(0);
  startBtn.onclick = async () => {
    if (timer) { elapsed += (performance.now() - t0) / 1000; stopTimer(); startBtn.textContent = "계속"; return; }
    unlockAudio();
    resetAlerts(elapsed);
    t0 = performance.now(); startBtn.textContent = "일시정지";
    try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
    tick();
  };
  document.getElementById("resetBtn").onclick = () => { stopTimer(); elapsed = 0; startBtn.textContent = "시작"; resetAlerts(0); paint(0); };
  document.getElementById("doneBtn").onclick = () => {
    const secs = Math.round(elapsed + (timer ? (performance.now() - t0) / 1000 : 0));
    stopTimer();
    saveBrew(secs);
  };
  paint(0);
}

function tick() {
  const sec = elapsed + (performance.now() - t0) / 1000;
  checkAlerts(sec);
  paint(sec);
  timer = requestAnimationFrame(tick);
}

function paint(sec) {
  const b = session.active.built;
  document.getElementById("clock").textContent = mmss(sec);
  let cur = -1;
  b.pours.forEach((p, k) => { if (sec >= p.t_s) cur = k; });
  document.querySelectorAll("#steps li[data-k]").forEach(li => {
    const k = Number(li.dataset.k);
    li.className = k === cur ? "now" : k < cur ? "done" : "";
  });
  const show = sec === 0 && !timer ? 0 : cur;
  const howto = document.getElementById("howto");
  if (howto.dataset.k !== String(show)) { howto.dataset.k = String(show); howto.innerHTML = show >= 0 ? howtoBox(b.pours[show], show) : ""; }
  const nxt = b.pours[cur + 1];
  document.getElementById("next").textContent = nxt
    ? `다음: ${mmss(nxt.t_s)}에 ${nxt.cumulative_g}g까지 (${Math.ceil(nxt.t_s - sec)}초 후)`
    : sec < b.targetTime_s ? "물줄기 마무리 · 드립 완료를 기다리세요" : "목표 시간 도달";
}

function saveBrew(actualTime) {
  const x = session.active;
  const dose = x.built.dose_g;
  const bean = state.beans.find(b => b.id === x.bean.id);
  if (bean && bean.remaining_g !== "" && bean.remaining_g != null) bean.remaining_g = Math.max(0, Number(bean.remaining_g) - dose);
  const brew = {
    id: uid(), date: new Date().toISOString(), beanId: x.bean.id, beanName: x.bean.name, roaster: x.bean.roaster || "", roast: x.bean.roast,
    cond: session.cond, built: x.built, actualTime_s: actualTime || null, rating: null,
  };
  state.history.unshift(brew);
  state.lastCond.beanId = ""; // 직접 고른 원두는 한 번 쓰고 다시 '추천받기'로
  save();
  renderRate(brew.id);
}

// ---------- 평가 ----------
function renderRate(brewId) {
  const brew = state.history.find(h => h.id === brewId);
  title.textContent = "평가";
  const r = { stars: 0, acidity: "ok", sweetness: "ok", bitter: "none", strength: "ok", again: "", memo: "", actualTime_s: brew.actualTime_s };
  view.innerHTML = `<div class="card">
    <h2>${esc(brew.beanName)} · ${esc(brew.built.name)}</h2>
    <div class="muted">${new Date(brew.date).toLocaleString("ko-KR")}</div>
    <h3>전체 만족도</h3>
    <div class="stars" id="stars">${[1, 2, 3, 4, 5].map(n => `<button data-n="${n}">★</button>`).join("")}</div>
    <h3>산미</h3>${seg("acidity", TASTE5, "ok")}
    <h3>단맛</h3>${seg("sweetness", TASTE5, "ok")}
    <p class="muted">'강함·좋음'은 진하지만 맛있었다는 뜻이라 레시피를 바꾸지 않아요. '부족'·'과함'일 때만 다음 추출을 조정해요.</p>
    <h3>쓴맛·떫음</h3>${seg("bitter", [["none", "없음"], ["some", "조금"], ["strong", "강함"]], "none")}
    <h3>농도</h3>${seg("strength", [["weak", "연함"], ["ok", "적당"], ["strong", "진함"]], "ok")}
    <h3>다시 마실래?</h3>${seg("again", [["yes", "예"], ["no", "아니오"]], "")}
    <div class="field"><label>실제 추출 시간 (초)</label><input type="number" inputmode="numeric" id="atime" value="${brew.actualTime_s || ""}" placeholder="타이머 미사용 시 입력"></div>
    <div class="field"><label>메모</label><textarea id="memo" rows="2" placeholder="예: 자몽 같은 산미, 끝맛 깔끔"></textarea></div>
    <button class="btn" id="saveRate">평가 저장</button>
    <button class="btn ghost" id="skip">나중에 하기</button>
  </div>`;
  const stars = document.getElementById("stars");
  stars.onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    r.stars = Number(b.dataset.n);
    stars.querySelectorAll("button").forEach(x => x.classList.toggle("on", Number(x.dataset.n) <= r.stars));
  };
  bindSeg(view, (k, v) => { r[k] = v; });
  document.getElementById("skip").onclick = () => setTab("history");
  document.getElementById("saveRate").onclick = () => {
    if (!r.stars) { alert("별점을 골라주세요"); return; }
    r.memo = document.getElementById("memo").value.trim();
    r.actualTime_s = Number(document.getElementById("atime").value) || null;
    const recipe = library.recipes.find(x => x.id === brew.built.recipeId);
    if (!recipe) { alert("레시피를 찾을 수 없어요 (라이브러리에서 삭제됨)"); return; }
    const out = recordRating(state, brew, r, recipe);
    state = out.state;
    save();
    view.innerHTML = `<div class="card"><h2>저장했어요 ${"★".repeat(r.stars)}</h2>
      <div class="notice">${esc(out.change || "이번 평가로는 설정을 바꾸지 않았어요. 점수에만 반영했어요.")}</div>
      <p class="muted">같은 원두로 이 레시피를 다시 추천할 때 적용돼요.</p>
      <button class="btn" id="home">처음으로</button></div>`;
    document.getElementById("home").onclick = () => setTab("today");
  };
}

// ---------- 원두 ----------
function renderBeans() {
  title.textContent = "원두";
  view.innerHTML = `<button class="btn" id="addBean">+ 원두 추가</button>
    ${state.beans.map(b => {
      const age = daysSince(b.roastDate);
      return `<div class="card list-item" data-id="${b.id}">
        <div><b>${esc(b.name)}</b> ${b.type === "blend" ? '<span class="pill">블렌드</span>' : ""}<div class="muted">${ROAST_LABEL[b.roast]}${age !== null ? ` · ${age}일차` : ""}${b.remaining_g !== "" && b.remaining_g != null ? ` · 남은 양 ${b.remaining_g}g` : ""}</div></div>
        <div class="row"><button class="btn small" data-use="${b.id}">☕ 내리기</button><button class="btn small ghost" data-edit="${b.id}">수정</button></div></div>`;
    }).join("") || '<p class="muted">등록된 원두가 없어요.</p>'}`;
  document.getElementById("addBean").onclick = () => editBean();
  view.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => editBean(b.dataset.edit));
  view.querySelectorAll("[data-use]").forEach(b => b.onclick = () => { state.lastCond.beanId = b.dataset.use; save(); setTab("today"); });
}

function editBean(id) {
  const bean = state.beans.find(b => b.id === id) || { id: uid(), type: "single", name: "", roast: 3, roastDate: today(), remaining_g: "", origin: "", roaster: "", process: "", acidity: null, sweetness: null, body: null, notes: "" };
  const isNew = !state.beans.some(b => b.id === bean.id);
  title.textContent = isNew ? "원두 추가" : "원두 수정";
  const slider = (k, l) => `<div class="field"><label>${l} <span id="${k}Lbl">${bean[k] ?? "자동"}</span></label>
    <input type="range" min="0" max="5" step="1" id="${k}" value="${bean[k] ?? 0}"></div>`;
  view.innerHTML = `<div class="card">
    <h2>① 기본 정보</h2>
    <p class="muted">봉투 사진(최대 3장)에서 로스터·원두 이름·로스팅일만 읽어요. 직접 써도 돼요.</p>
    <div class="photos" id="photos"></div>
    <input type="file" id="photoInput" accept="image/*" multiple hidden>
    <div class="row"><button class="btn ghost" id="addPhoto">📷 사진 찍기 / 선택</button>
      <button class="btn" id="scan" disabled>사진 읽기</button></div>
    <div class="muted" id="scanStatus" style="margin-top:8px"></div>
    <div class="field"><label>로스터</label><input id="roaster" value="${esc(bean.roaster)}" placeholder="예: 모모스커피"></div>
    <div class="field"><label>이름 *</label><input id="name" value="${esc(bean.name)}" placeholder="예: 에티오피아 예가체프 코체레 / 하우스 블렌드"></div>
    <div class="field"><label>로스팅일 *</label><input type="date" id="roastDate" value="${esc(bean.roastDate)}">
      <div class="seg" style="margin-top:6px" id="dateQuick"><button type="button" data-d="0">오늘</button><button type="button" data-d="1">어제</button><button type="button" data-d="2">그저께</button><button type="button" data-d="7">일주일 전</button></div></div>
    <div class="field"><label>남은 양 (g) — 비우면 차감 안 함</label><input type="number" inputmode="numeric" id="remaining_g" value="${esc(bean.remaining_g)}"></div>
  </div>
  <div class="card">
    <h2>② 세부 정보</h2>
    <button class="btn" id="lookup">🔎 인터넷에서 찾아 채우기</button>
    <div class="muted" id="lookupStatus" style="margin-top:8px">${state.settings.aiKey ? "로스터·이름으로 로스터리 상품 페이지 등을 찾아 원산지·가공·컵노트를 채워요." : "설정에 Claude API 키를 넣으면 자동으로 찾아 채워요. 지금은 검색 페이지를 열어드려요."}</div>
    <h3>종류</h3>${seg("type", [["single", "싱글 오리진"], ["blend", "블렌드"]], bean.type || "single")}
    <h3>배전도 *</h3>${seg("roast", Object.entries(ROAST_LABEL).map(([k, v]) => [k, v.replace("미디엄 ", "M.")]), bean.roast)}
    <div class="field"><label id="originLbl">${bean.type === "blend" ? "구성 (국가·비율)" : "원산지"}</label><input id="origin" value="${esc(bean.origin)}" placeholder="${bean.type === "blend" ? "예: 브라질 60%, 에티오피아 40%" : "예: 에티오피아"}"></div>
    <h3>가공 방식</h3>${seg("process", [["washed", "워시드"], ["natural", "내추럴"], ["honey", "허니"], ["other", "기타"]], bean.process)}
    <div class="field"><label>향미 노트</label><input id="notes" value="${esc(bean.notes)}" placeholder="자스민, 베리, 초콜릿"></div>
    <p class="muted">맛 슬라이더를 0에 두면 배전도 기본값을 써요.</p>
    ${slider("acidity", "산미")}${slider("sweetness", "단맛")}${slider("body", "바디")}
    <button class="btn" id="saveBean">저장</button>
    ${isNew ? "" : '<button class="btn danger" id="delBean">삭제</button>'}
    <button class="btn ghost" id="cancel">취소</button></div>`;
  bindSeg(view, (k, v) => { bean[k] = k === "roast" ? Number(v) : v; if (k === "type") paintType(); });
  function paintType() {
    const blend = bean.type === "blend";
    document.getElementById("originLbl").textContent = blend ? "구성 (국가·비율)" : "원산지";
    document.getElementById("origin").placeholder = blend ? "예: 브라질 60%, 에티오피아 40%" : "예: 에티오피아";
  }
  for (const k of ["acidity", "sweetness", "body"]) {
    const el = document.getElementById(k);
    el.oninput = () => { document.getElementById(k + "Lbl").textContent = el.value === "0" ? "자동" : el.value; };
  }
  document.getElementById("cancel").onclick = renderBeans;
  document.getElementById("dateQuick").onclick = e => {
    const b = e.target.closest("[data-d]"); if (!b) return;
    const d = new Date(); d.setDate(d.getDate() - Number(b.dataset.d));
    const el = document.getElementById("roastDate");
    el.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    el.classList.add("filled");
  };
  bindPhotoScan(bean);
  bindLookup(bean);
  document.getElementById("saveBean").onclick = () => {
    const v = k => document.getElementById(k).value.trim();
    bean.name = v("name");
    bean.roastDate = v("roastDate");
    if (!bean.name || !bean.roastDate) { alert("이름과 로스팅일을 입력해주세요"); return; }
    bean.remaining_g = v("remaining_g") === "" ? "" : Number(v("remaining_g"));
    bean.roaster = v("roaster"); bean.origin = translateOrigin(v("origin")); bean.notes = translateNotes(v("notes"));
    for (const k of ["acidity", "sweetness", "body"]) { const n = Number(v(k)); bean[k] = n === 0 ? null : n; }
    if (isNew) state.beans.push(bean);
    else state.beans = state.beans.map(b => b.id === bean.id ? bean : b);
    save(); renderBeans();
  };
  if (!isNew) document.getElementById("delBean").onclick = () => {
    if (!confirm(`'${bean.name}'을(를) 삭제할까요?`)) return;
    state.beans = state.beans.filter(b => b.id !== bean.id); save(); renderBeans();
  };
}

// ---------- 사진으로 원두 입력 ----------
const MAX_PHOTOS = 3;
const FIELD_LABEL = { type: "싱글/블렌드", name: "이름", roast: "배전도", roastDate: "로스팅일", remaining_g: "용량", roaster: "로스터",
  origin: "원산지", process: "가공 방식", notes: "향미 노트", acidity: "산미", sweetness: "단맛", body: "바디" };

function bindPhotoScan(bean) {
  const photos = [];
  const input = document.getElementById("photoInput");
  const box = document.getElementById("photos");
  const scanBtn = document.getElementById("scan");
  const addBtn = document.getElementById("addPhoto");
  const status = document.getElementById("scanStatus");
  const paint = () => {
    box.innerHTML = photos.map((p, i) => `<div class="ph"><img src="${p.url}" alt=""><button data-rm="${i}">✕</button></div>`).join("");
    scanBtn.disabled = !photos.length;
    addBtn.disabled = photos.length >= MAX_PHOTOS;
    addBtn.textContent = photos.length ? `사진 추가 (${photos.length}/${MAX_PHOTOS})` : "사진 찍기 / 선택";
  };
  addBtn.onclick = () => input.click();
  input.onchange = () => {
    const room = MAX_PHOTOS - photos.length;
    const picked = [...input.files];
    picked.slice(0, room).forEach(f => photos.push({ file: f, url: URL.createObjectURL(f) }));
    if (picked.length > room) status.textContent = `사진은 최대 ${MAX_PHOTOS}장까지예요. 앞의 ${room}장만 넣었어요.`;
    input.value = "";
    paint();
  };
  box.onclick = e => {
    const b = e.target.closest("[data-rm]"); if (!b) return;
    const [p] = photos.splice(Number(b.dataset.rm), 1);
    URL.revokeObjectURL(p.url); paint();
  };
  scanBtn.onclick = async () => {
    scanBtn.disabled = addBtn.disabled = true;
    try {
      const { scanBean } = await import("./photoScan.js");
      const res = await scanBean(photos.map(p => p.file), state.settings, msg => { status.textContent = msg; });
      // 키가 있으면 사진에서는 기본 정보만 쓰고 세부 정보는 인터넷 검색으로 채운다
      const BASIC = ["name", "roaster", "roastDate", "remaining_g", "type"];
      const fields = state.settings.aiKey ? Object.fromEntries(Object.entries(res.fields).filter(([k]) => BASIC.includes(k))) : res.fields;
      const found = applyBeanFields(bean, fields);
      const missing = ["roaster", "name", "roastDate"].filter(k => !found.includes(k));
      status.innerHTML = found.length
        ? `<span style="color:var(--accent2)">${res.fields.type === "blend" ? "🔀 블렌드로 인식했어요. " : res.fields.type === "single" ? "📍 싱글 오리진으로 인식했어요. " : ""}✓ ${res.method === "ai" ? "AI로" : "글자 인식으로"} ${found.map(k => FIELD_LABEL[k]).join(", ")} 항목을 채웠어요.</span>
           ${missing.length ? `<br>${missing.map(k => FIELD_LABEL[k]).join(", ")}은(는) 못 찾았어요. 직접 입력해주세요.` : ""}
           <br>${state.settings.aiKey ? "이어서 ② 세부 정보를 인터넷에서 찾아요…" : "확인 후 저장을 눌러주세요."}`
        : "글자를 거의 못 읽었어요. 라벨이 정면으로 크게 나오게 다시 찍어보세요.";
      if (res.rawText) status.innerHTML += `<details style="margin-top:6px"><summary>읽은 글자 보기</summary><pre style="white-space:pre-wrap;font-size:12px">${esc(res.rawText)}</pre></details>`;
      if (state.settings.aiKey && document.getElementById("name").value.trim()) document.getElementById("lookup").click();
    } catch (e) {
      status.textContent = "인식 실패: " + e.message;
    } finally {
      paint();
    }
  };
  paint();
}

// ② 로스터·이름으로 인터넷에서 세부 정보 찾기
const DETAIL_FIELDS = ["type", "roast", "origin", "process", "notes", "acidity", "sweetness", "body"];
function bindLookup(bean) {
  const btn = document.getElementById("lookup");
  const status = document.getElementById("lookupStatus");
  btn.onclick = async () => {
    const roaster = document.getElementById("roaster").value.trim();
    const name = document.getElementById("name").value.trim();
    if (!name) { status.textContent = "원두 이름을 먼저 넣어주세요."; return; }
    if (!state.settings.aiKey) {
      window.open(`https://www.google.com/search?q=${encodeURIComponent(`${roaster} ${name} 원두 컵노트 가공`)}`, "_blank");
      status.textContent = "검색 결과를 보고 아래 칸을 채워주세요. 자동으로 채우려면 설정에 API 키를 넣으세요.";
      return;
    }
    btn.disabled = true;
    try {
      const { webLookup } = await import("./photoScan.js");
      const res = await webLookup(roaster, name, state.settings.aiKey, msg => { status.textContent = msg; });
      const fields = Object.fromEntries(Object.entries(res.fields).filter(([k]) => DETAIL_FIELDS.includes(k)));
      const found = applyBeanFields(bean, fields);
      status.innerHTML = found.length
        ? `<span style="color:var(--accent2)">✓ ${found.map(k => FIELD_LABEL[k]).join(", ")} 항목을 채웠어요.</span>${res.matched ? ` <span class="muted">(${esc(res.matched)})</span>` : ""}
           ${res.sources.length ? `<div style="margin-top:6px">출처: ${res.sources.slice(0, 3).map(u => `<a href="${esc(u.url)}" target="_blank" rel="noopener" style="color:var(--accent)">${esc(u.title || new URL(u.url).hostname)}</a>`).join(" · ")}</div>` : ""}
           <div>확인 후 저장을 눌러주세요.</div>`
        : `이 원두 정보를 찾지 못했어요. 로스터·이름을 봉투 표기 그대로 넣어 다시 시도하거나 직접 입력해주세요.`;
    } catch (e) {
      status.textContent = "검색 실패: " + e.message;
    } finally {
      btn.disabled = false;
    }
  };
}

// 인식 결과를 폼에 반영하고, 채운 항목 목록을 돌려줌
function applyBeanFields(bean, f) {
  f = { ...f, notes: translateNotes(f.notes), origin: translateOrigin(f.origin) };
  const found = [];
  const setInput = (id, v) => {
    const el = document.getElementById(id);
    el.value = v; el.classList.add("filled"); found.push(id);
  };
  for (const k of ["name", "roastDate", "remaining_g", "roaster", "origin", "notes"]) if (f[k] != null && f[k] !== "") setInput(k, f[k]);
  for (const k of ["type", "roast", "process"]) {
    if (f[k] == null) continue;
    bean[k] = f[k];
    document.querySelectorAll(`[data-seg="${k}"] button`).forEach(b => b.classList.toggle("on", b.dataset.v === String(f[k])));
    found.push(k);
  }
  if (f.type) {
    const blend = f.type === "blend";
    document.getElementById("originLbl").textContent = blend ? "구성 (국가·비율)" : "원산지";
  }
  for (const k of ["acidity", "sweetness", "body"]) {
    if (f[k] == null) continue;
    const el = document.getElementById(k);
    el.value = f[k];
    document.getElementById(k + "Lbl").textContent = f[k];
    found.push(k);
  }
  return found;
}

// ---------- 기록 ----------
function renderHistory() {
  title.textContent = "기록";
  const board = recipeLeaderboard(state, library).filter(x => x.n);
  view.innerHTML = `${board.length ? `<div class="card"><h2>레시피 순위</h2>${board.map((x, i) =>
      `<div class="list-item"><span>${i + 1}. ${esc(x.name)}</span><span class="muted">${x.avg.toFixed(1)}★ · ${x.n}회</span></div>`).join("")}
      <p class="muted">평가가 적은 레시피는 3.5점 쪽으로 보정해 순위를 매겨요.</p></div>` : ""}
    ${state.history.map(h => `<div class="card">
      <div class="row between"><b>${h.roaster || beanById(h.beanId)?.roaster ? `<span class="muted">${esc(h.roaster || beanById(h.beanId).roaster)}</span> ` : ""}${esc(h.beanName)}</b>
        <span class="row"><span class="muted">${new Date(h.date).toLocaleDateString("ko-KR")}</span>
        <button class="icon-btn" data-del="${h.id}" aria-label="기록 삭제">🗑</button></span></div>
      <div class="muted">${esc(h.built.name)} · ${h.built.mode === "iced" ? "아이스" : "핫"} · ${h.built.temp_c}° · ${h.built.grind_clicks}${esc(h.built.grind_unit || "클릭")}${h.actualTime_s ? ` · ${mmss(h.actualTime_s)}` : ""}</div>
      ${h.rating ? `<div>${"★".repeat(h.rating.stars)}<span class="muted">${"★".repeat(5 - h.rating.stars)}</span> ${esc(h.rating.memo)}</div>
        <div class="muted">산미 ${TASTE5_LABEL[h.rating.acidity] || "-"} · 단맛 ${TASTE5_LABEL[h.rating.sweetness] || "-"}</div>
        ${h.learned ? `<div class="muted">→ ${esc(h.learned)}</div>` : ""}`
        : `<button class="btn small" data-rate="${h.id}">평가하기</button>`}
    </div>`).join("") || '<p class="muted">아직 기록이 없어요.</p>'}`;
  view.querySelectorAll("[data-rate]").forEach(b => b.onclick = () => renderRate(b.dataset.rate));
  view.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
    const h = state.history.find(x => x.id === b.dataset.del);
    if (!h) return;
    const when = new Date(h.date).toLocaleDateString("ko-KR");
    if (!confirm(`${when} '${h.beanName}' 기록을 삭제할까요?\n평가 점수와 이 평가로 바뀐 레시피 보정, 원두 남은 양도 되돌려요.`)) return;
    const out = deleteBrew(state, h.id);
    state = out.state; save(); renderHistory();
    if (out.reverted.length) {
      const n = document.createElement("div");
      n.className = "notice"; n.textContent = `삭제했어요. 되돌린 것: ${out.reverted.join(", ")}`;
      view.prepend(n);
    }
  });
}

// ---------- 설정 ----------
function renderSettings() {
  title.textContent = "설정";
  const s = state.settings;
  const counts = library.recipes.reduce((a, r) => (a[r.status] = (a[r.status] || 0) + 1, a), {});
  const eq = state.equipment;
  view.innerHTML = `<div class="card"><h2>드리퍼</h2>
      ${eq.drippers.map(d => `<div class="list-item" style="margin:8px 0"><div><b>${esc(d.name)}</b>
        <div class="muted">${SHAPE_LABEL[d.shape] || ""} · ${SPEED_LABEL[d.speed] || "보통"}${d.grindOffsetUm ? ` · 분쇄 ${d.grindOffsetUm > 0 ? "+" : ""}${d.grindOffsetUm}µm` : ""}</div></div>
        <button class="btn small ghost" data-edit-d="${d.id}">수정</button></div>`).join("")}
      <button class="btn ghost" id="addDripper">+ 드리퍼 추가</button></div>
    <div class="card"><h2>그라인더</h2>
      ${eq.grinders.map(g => `<div class="list-item" style="margin:8px 0"><div><b>${esc(g.name)}</b> ${g.id === eq.activeGrinder ? '<span class="pill new">기본</span>' : ""}
        <div class="muted">1${esc(g.unit)} = ${+g.umPerStep.toFixed(3)}µm</div></div>
        <button class="btn small ghost" data-edit-g="${g.id}">수정</button></div>`).join("")}
      <button class="btn ghost" id="addGrinder">+ 그라인더 추가</button></div>
    <div class="card"><h2>레시피 라이브러리</h2>
      <div class="muted">${library.recipes.length}개 · 기본 ${counts.seed || 0} · 검증 ${counts.active || 0} · 후보 ${counts.candidate || 0}${library.generatedAt ? `<br>갱신 ${new Date(library.generatedAt).toLocaleString("ko-KR")}` : ""}</div>
      <button class="btn" id="refresh">지금 새로 받기</button></div>
    <div class="card"><h2>AI 인식 · 인터넷 검색 (선택)</h2>
      <p class="muted">원두 사진을 정확하게 읽고, 로스터·이름으로 인터넷에서 원산지·가공·컵노트를 찾아 채워요. 검색은 한 번에 최대 4회 (회당 약 $0.01 + 사용량). Anthropic API 키가 필요하고 사용한 만큼 요금이 나가요.
      키는 이 폰에만 저장되고 사진은 인식할 때만 Anthropic으로 전송돼요. 비워두면 무료 글자 인식을 써요.</p>
      <div class="field"><label>API 키 ${s.aiKey ? "(저장됨)" : ""}</label>
      <input type="password" id="aiKey" placeholder="sk-ant-..." value="" autocomplete="off"></div>
      <div class="row"><button class="btn small" id="saveKey">저장</button>
      ${s.aiKey ? '<button class="btn small danger" id="delKey">키 삭제</button>' : ""}</div></div>
    <div class="card"><h2>백업</h2>
      <p class="muted">원두·기록·학습값은 이 폰에만 저장돼요. 내보낸 파일은 '파일 앱 → iCloud Drive'에 저장해두세요.</p>
      <div class="muted">마지막 백업: ${s.lastBackupAt ? new Date(s.lastBackupAt).toLocaleString("ko-KR") : "없음"}</div>
      <button class="btn ghost" id="export">내보내기 (JSON)</button>
      <label class="btn ghost" style="text-align:center">가져오기<input type="file" id="import" accept="application/json" hidden></label>
    </div>`;
  view.querySelectorAll("[data-edit-d]").forEach(b => b.onclick = () => editDripper(b.dataset.editD));
  view.querySelectorAll("[data-edit-g]").forEach(b => b.onclick = () => editGrinder(b.dataset.editG));
  document.getElementById("addDripper").onclick = () => editDripper();
  document.getElementById("addGrinder").onclick = () => editGrinder();
  document.getElementById("saveKey").onclick = () => {
    const k = document.getElementById("aiKey").value.trim();
    if (!k.startsWith("sk-ant-")) return alert("sk-ant- 로 시작하는 키를 넣어주세요");
    s.aiKey = k; save(); renderSettings();
  };
  const del = document.getElementById("delKey");
  if (del) del.onclick = () => { delete s.aiKey; save(); renderSettings(); };
  document.getElementById("refresh").onclick =async () => { await loadLibrary(true); renderSettings(); };
  document.getElementById("export").onclick = async () => { if (await doBackup()) renderSettings(); };
  document.getElementById("import").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!Array.isArray(data.beans) || !Array.isArray(data.history)) throw new Error("형식이 달라요");
      if (!confirm("현재 데이터를 백업 파일로 바꿀까요?")) return;
      const keepKey = state.settings.aiKey;
      state = { ...defaultState(), ...data };
      if (keepKey) state.settings.aiKey = keepKey;
      ensureEquipment();
      save(); alert("가져왔어요"); renderSettings();
    } catch (err) { alert("가져오기 실패: " + err.message); }
  };
}

// ---------- 장비 (드리퍼·그라인더) ----------
// 레시피는 기준 드리퍼 2종(A27=원뿔형, Kalita101=평바닥·사다리꼴) 기준. 새 드리퍼는 형태로 매핑하고 개별 분쇄 보정을 둔다.
const SHAPE_LABEL = { cone: "원뿔형", flat: "평바닥·사다리꼴" };
const SPEED_LABEL = { fast: "빠름", normal: "보통", slow: "느림" };
// 원뿔형·빠른 평바닥 → A27(원뿔형) 레시피, 느린/보통 평바닥·사다리꼴 → 칼리타 101 레시피
const baseFor = d => (d.shape === "flat" && d.speed !== "fast" ? "Kalita101" : "A27");
// 예전 데이터(base만 있음) → 형태·속도 채우기
function normalizeDripper(d) {
  const shape = d.shape || (d.base === "Kalita101" ? "flat" : "cone");
  const speed = d.speed || (d.base === "Kalita101" ? "slow" : "normal");
  const out = { grindOffsetUm: 0, ...d, shape, speed };
  out.base = baseFor(out);
  return out;
}
const DRIPPER_PRESETS = [
  { name: "하리오 V60", shape: "cone", speed: "normal", grindOffsetUm: 0 },
  { name: "하리오 네오", shape: "cone", speed: "normal", grindOffsetUm: 0 },
  { name: "하리오 알파", shape: "cone", speed: "normal", grindOffsetUm: 0 },
  { name: "UFO 드리퍼", shape: "cone", speed: "normal", grindOffsetUm: 0 },
  { name: "오리가미", shape: "cone", speed: "normal", grindOffsetUm: 0 },
  { name: "고노", shape: "cone", speed: "normal", grindOffsetUm: 0 },
  { name: "하리오 스위치", shape: "cone", speed: "normal", grindOffsetUm: 0 },
  { name: "케멕스", shape: "cone", speed: "slow", grindOffsetUm: 50 },
  { name: "오레아 V4", shape: "flat", speed: "fast", grindOffsetUm: -25 },
  { name: "에이프릴", shape: "flat", speed: "fast", grindOffsetUm: -25 },
  { name: "타임모어 B75", shape: "flat", speed: "fast", grindOffsetUm: -25 },
  { name: "칼리타 웨이브", shape: "flat", speed: "slow", grindOffsetUm: 0 },
  { name: "칼리타 102", shape: "flat", speed: "slow", grindOffsetUm: 0 },
  { name: "멜리타", shape: "flat", speed: "slow", grindOffsetUm: 0 },
  { name: "클레버", shape: "flat", speed: "slow", grindOffsetUm: 0 },
];
// 제조사 공개값 기준 (실제와 다르면 보정값을 고치면 됨)
const GRINDER_PRESETS = [
  { name: "홀츠클로츠 더 매버릭 2.0", unit: "클릭", steps: 220, um: 1000 },
  { name: "코만단테 C40", unit: "클릭", steps: 1, um: 30 },
  { name: "1Zpresso K-Ultra", unit: "눈금", steps: 1, um: 20 },
];

function ensureEquipment() {
  if (state.equipment?.drippers?.length && state.equipment?.grinders?.length) {
    state.equipment.drippers = state.equipment.drippers.map(normalizeDripper);
    save();
    return;
  }
  const libD = library?.equipment?.drippers || {};
  const drippers = Object.entries(libD).map(([id, d]) => normalizeDripper({ id, name: d.name, base: id, grindOffsetUm: 0 }));
  if (!drippers.length) drippers.push(normalizeDripper({ id: "A27", name: "홀츠클로츠 A27", base: "A27" }));
  state.equipment = {
    drippers,
    grinders: [{ id: "Maverick2", name: "홀츠클로츠 더 매버릭 2.0", unit: "클릭", umPerStep: state.settings.umPerClick || 1000 / 220, calib: { steps: 220, um: 1000 } }],
    activeGrinder: "Maverick2",
  };
  save();
}

function editDripper(id) {
  const eq = state.equipment;
  const d = normalizeDripper(eq.drippers.find(x => x.id === id) || { id: "d-" + uid(), name: "", shape: "cone", speed: "normal", grindOffsetUm: 0 });
  const isNew = !eq.drippers.some(x => x.id === d.id);
  const g = getGrinder();
  title.textContent = isNew ? "드리퍼 추가" : "드리퍼 수정";
  view.innerHTML = `<div class="card">
    ${isNew ? `<div class="field"><label>목록에서 고르기</label><select id="preset"><option value="">직접 입력</option>
      ${DRIPPER_PRESETS.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join("")}</select></div>` : ""}
    <div class="field"><label>이름 *</label><input id="dName" value="${esc(d.name)}" placeholder="예: 하리오 V60 02"></div>
    <h3>형태</h3>${seg("shape", Object.entries(SHAPE_LABEL), d.shape)}
    <h3>추출 속도</h3>${seg("speed", Object.entries(SPEED_LABEL), d.speed)}
    <p class="muted">물이 빨리 빠지면 산미·향이, 느리면 단맛·바디가 살아나요. 모르면 '보통'으로 두세요.</p>
    <div class="field"><label>분쇄 보정 <span id="offLbl"></span></label>
      <input type="range" min="-100" max="100" step="25" id="dOff" value="${d.grindOffsetUm}"></div>
    <p class="muted">물이 빨리 빠지는 드리퍼는 가늘게(−), 느린 드리퍼는 굵게(+). 모르면 0으로 두세요. 평가가 쌓이면 원두별로 자동 보정돼요.</p>
    <button class="btn" id="saveD">저장</button>
    ${!isNew && eq.drippers.length > 1 ? '<button class="btn danger" id="delD">삭제</button>' : ""}
    <button class="btn ghost" id="cancelD">취소</button></div>`;
  const off = document.getElementById("dOff");
  const paintOff = () => {
    const v = Number(off.value);
    document.getElementById("offLbl").textContent = v === 0 ? "0 (기준과 같음)" : `${v > 0 ? "+" : ""}${v}µm (${g.name} 약 ${v > 0 ? "+" : ""}${Math.round(v / g.umPerStep)}${g.unit})`;
  };
  off.oninput = paintOff; paintOff();
  bindSeg(view, (k, v) => { d[k] = v; });
  const preset = document.getElementById("preset");
  if (preset) preset.onchange = () => {
    const p = DRIPPER_PRESETS[preset.value]; if (!p) return;
    document.getElementById("dName").value = p.name;
    d.shape = p.shape; d.speed = p.speed;
    view.querySelectorAll('[data-seg="shape"] button').forEach(b => b.classList.toggle("on", b.dataset.v === p.shape));
    view.querySelectorAll('[data-seg="speed"] button').forEach(b => b.classList.toggle("on", b.dataset.v === p.speed));
    off.value = p.grindOffsetUm; paintOff();
  };
  document.getElementById("cancelD").onclick = renderSettings;
  document.getElementById("saveD").onclick = () => {
    d.name = document.getElementById("dName").value.trim();
    if (!d.name) return alert("이름을 입력해주세요");
    d.grindOffsetUm = Number(off.value);
    d.base = baseFor(d);
    if (isNew) eq.drippers.push(d); else eq.drippers = eq.drippers.map(x => x.id === d.id ? d : x);
    save(); renderSettings();
  };
  const del = document.getElementById("delD");
  if (del) del.onclick = () => {
    if (!confirm(`'${d.name}'을(를) 삭제할까요? 이 드리퍼의 기록은 남아요.`)) return;
    eq.drippers = eq.drippers.filter(x => x.id !== d.id);
    if (state.lastCond.dripper === d.id) state.lastCond.dripper = eq.drippers[0].id;
    save(); renderSettings();
  };
}

function editGrinder(id) {
  const eq = state.equipment;
  const g = eq.grinders.find(x => x.id === id) || { id: "g-" + uid(), name: "", unit: "클릭", umPerStep: 30 };
  const isNew = !eq.grinders.some(x => x.id === g.id);
  const cal = g.calib || { steps: 1, um: +g.umPerStep.toFixed(3) };
  title.textContent = isNew ? "그라인더 추가" : "그라인더 수정";
  view.innerHTML = `<div class="card">
    ${isNew ? `<div class="field"><label>목록에서 고르기</label><select id="preset"><option value="">직접 입력</option>
      ${GRINDER_PRESETS.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join("")}</select></div>` : ""}
    <div class="field"><label>이름 *</label><input id="gName" value="${esc(g.name)}" placeholder="예: 코만단테 C40"></div>
    <h3>단위</h3>${seg("unit", [["클릭", "클릭"], ["눈금", "눈금"], ["단계", "단계"]], g.unit)}
    <h3>분쇄 크기 보정</h3>
    <div class="row"><input type="number" inputmode="decimal" id="calSteps" value="${cal.steps}" style="flex:1">
      <span id="unitLbl">${esc(g.unit)} =</span>
      <input type="number" inputmode="decimal" id="calUm" value="${cal.um}" style="flex:1"><span>µm</span></div>
    <p class="muted" id="calInfo"></p>
    <p class="muted">0(버가 맞닿은 지점)부터 몇 ${esc(g.unit)}에서 몇 µm인지 넣어주세요. 예: 매버릭은 220클릭 = 1000µm. 제조사 표 기준 값이 있으면 그걸 쓰면 돼요.</p>
    <label class="row" style="margin:10px 0"><input type="checkbox" id="gDefault" style="width:auto" ${eq.activeGrinder === g.id || isNew && eq.grinders.length === 0 ? "checked" : ""}> 기본 그라인더로 쓰기</label>
    <button class="btn" id="saveG">저장</button>
    ${!isNew && eq.grinders.length > 1 ? '<button class="btn danger" id="delG">삭제</button>' : ""}
    <button class="btn ghost" id="cancelG">취소</button></div>`;
  const steps = document.getElementById("calSteps"), um = document.getElementById("calUm");
  const info = () => {
    const per = Number(um.value) / Number(steps.value);
    document.getElementById("calInfo").textContent = per > 0
      ? `1${g.unit} ≈ ${per.toFixed(2)}µm · 핸드드립 750µm ≈ ${Math.round(750 / per)}${g.unit}` : "숫자를 확인해주세요";
  };
  steps.oninput = um.oninput = info; info();
  bindSeg(view, (k, v) => { g[k] = v; document.getElementById("unitLbl").textContent = v + " ="; info(); });
  const preset = document.getElementById("preset");
  if (preset) preset.onchange = () => {
    const p = GRINDER_PRESETS[preset.value]; if (!p) return;
    document.getElementById("gName").value = p.name;
    g.unit = p.unit; steps.value = p.steps; um.value = p.um;
    view.querySelectorAll('[data-seg="unit"] button').forEach(b => b.classList.toggle("on", b.dataset.v === p.unit));
    document.getElementById("unitLbl").textContent = p.unit + " ="; info();
  };
  document.getElementById("cancelG").onclick = renderSettings;
  document.getElementById("saveG").onclick = () => {
    g.name = document.getElementById("gName").value.trim();
    const per = Number(um.value) / Number(steps.value);
    if (!g.name) return alert("이름을 입력해주세요");
    if (!(per > 0.5 && per < 500)) return alert("보정 값을 확인해주세요 (1단위당 0.5~500µm)");
    g.umPerStep = per; g.calib = { steps: Number(steps.value), um: Number(um.value) };
    if (isNew) eq.grinders.push(g); else eq.grinders = eq.grinders.map(x => x.id === g.id ? g : x);
    if (document.getElementById("gDefault").checked) { eq.activeGrinder = g.id; state.lastCond.grinder = g.id; }
    save(); renderSettings();
  };
  const del = document.getElementById("delG");
  if (del) del.onclick = () => {
    if (!confirm(`'${g.name}'을(를) 삭제할까요?`)) return;
    eq.grinders = eq.grinders.filter(x => x.id !== g.id);
    if (eq.activeGrinder === g.id) eq.activeGrinder = eq.grinders[0].id;
    if (state.lastCond.grinder === g.id) state.lastCond.grinder = eq.activeGrinder;
    save(); renderSettings();
  };
}

// ---------- 백업 ----------
const BACKUP_EVERY_DAYS = 7;
// 성공하면 true. 공유 시트에서 취소하면 false
async function doBackup() {
  const { aiKey, ...safeSettings } = state.settings; // API 키는 백업 파일에 넣지 않음
  const blob = new Blob([JSON.stringify({ ...state, settings: safeSettings }, null, 2)], { type: "application/json" });
  const file = new File([blob], `coffee-backup-${today()}.json`, { type: "application/json" });
  let ok = false;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); ok = true; }
    catch (e) { if (e.name === "AbortError") return false; }
  }
  if (!ok) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
    ok = true;
  }
  state.settings.lastBackupAt = new Date().toISOString();
  state.settings.backupSnoozeUntil = null;
  save();
  return true;
}

function backupDue(now = Date.now()) {
  const s = state.settings;
  if (!state.beans.length && !state.history.length) return false;
  if (s.backupSnoozeUntil && now < new Date(s.backupSnoozeUntil).getTime()) return false;
  // 백업한 적 없으면: 첫 평가가 생긴 뒤부터 알림
  if (!s.lastBackupAt) return state.history.some(h => h.rating);
  const days = (now - new Date(s.lastBackupAt).getTime()) / 86400000;
  const changedSince = state.history.some(h => h.date > s.lastBackupAt);
  return days >= BACKUP_EVERY_DAYS && changedSince;
}

function backupBanner() {
  if (!backupDue()) return "";
  const last = state.settings.lastBackupAt;
  return `<div class="notice" id="backupBanner">
    💾 ${last ? `마지막 백업 후 ${Math.floor((Date.now() - new Date(last)) / 86400000)}일 지났어요.` : "아직 백업한 적이 없어요."}
    폰에만 저장된 기록이라 한 번 내보내 두세요.
    <div class="row" style="margin-top:8px"><button class="btn small" id="backupNow">지금 백업</button>
    <button class="btn small ghost" id="backupLater">내일 다시</button></div></div>`;
}
function bindBackupBanner() {
  const now = document.getElementById("backupNow");
  if (!now) return;
  now.onclick = async () => { if (await doBackup()) document.getElementById("backupBanner")?.remove(); };
  document.getElementById("backupLater").onclick = () => {
    state.settings.backupSnoozeUntil = new Date(Date.now() + 86400000).toISOString(); save();
    document.getElementById("backupBanner")?.remove();
  };
}

// ---------- 시작 ----------
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
await loadLibrary();
ensureEquipment();
if (!state.equipment.drippers.some(d => d.id === state.lastCond.dripper)) state.lastCond.dripper = state.equipment.drippers[0].id;
renderToday();
