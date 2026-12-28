// 추천·레시피 계산·학습 로직 (UI와 분리된 순수 함수)

export const TASTE_LABEL = { "-2": "산미 ++", "-1": "산미 +", "0": "균형", "1": "단맛 +", "2": "단맛 ++" };
export const STRENGTH_LABEL = { light: "가볍게", normal: "보통", strong: "진하게" };
export const ROAST_LABEL = { 1: "라이트", 2: "미디엄 라이트", 3: "미디엄", 4: "미디엄 다크", 5: "다크" };
const STRENGTHS = ["light", "normal", "strong"];
const PRIOR_MEAN = 3.5;
const PRIOR_WEIGHT = 3;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function daysSince(dateStr, today = new Date()) {
  if (!dateStr) return null;
  const d = new Date(dateStr + "T00:00:00");
  return Math.floor((today - d) / 86400000);
}

export function roastBand(roast) {
  return roast <= 2 ? "light" : roast === 3 ? "medium" : "dark";
}

// 오늘 입력 → 실제로 적용할 맛 방향·농도
export function effectiveCondition(c) {
  let taste = c.taste;
  let strength = c.strength;
  if (c.stomach === "sensitive") taste = clamp(taste + 1, -2, 2);
  if (c.sleep === "tired" && strength === "light") strength = "normal";
  return { ...c, taste, strength };
}

// ---------- 원두 선택 ----------
export function beanDefaults(roast) {
  // 배전도 기준 기본 맛 프로파일 (1~5)
  return {
    1: { acidity: 5, sweetness: 3, body: 2 },
    2: { acidity: 4, sweetness: 4, body: 3 },
    3: { acidity: 3, sweetness: 4, body: 3 },
    4: { acidity: 2, sweetness: 3, body: 4 },
    5: { acidity: 1, sweetness: 2, body: 5 },
  }[roast];
}

export function beanProfile(bean) {
  let d = beanDefaults(bean.roast);
  // 블렌드는 보통 균형·바디 위주로 설계됨 → 기본값에서 산미 -1, 바디 +1 (직접 입력한 값이 있으면 그 값 우선)
  if (bean.type === "blend") d = { acidity: Math.max(1, d.acidity - 1), sweetness: d.sweetness, body: Math.min(5, d.body + 1) };
  return {
    acidity: bean.acidity ?? d.acidity,
    sweetness: bean.sweetness ?? d.sweetness,
    body: bean.body ?? d.body,
  };
}

export function scoreBean(bean, cond, state, today = new Date()) {
  const p = beanProfile(bean);
  const reasons = [];
  let s = 0;
  const age = daysSince(bean.roastDate, today);
  if (age !== null) {
    if (age < 3) { s -= 2; reasons.push("로스팅 직후라 가스가 많음"); }
    else if (age <= 7) s += 1;
    else if (age <= 30) { s += 2; reasons.push(`로스팅 ${age}일차, 맛이 좋은 시기`); }
    else if (age <= 45) s += 0;
    else { s -= 2; reasons.push("로스팅 후 오래됨"); }
  }
  // 맛 방향: 음수 = 산미, 양수 = 단맛
  if (cond.taste < 0) { s += (p.acidity - 3) * -cond.taste * 0.8; if (p.acidity >= 4) reasons.push("산미가 살아있는 원두"); }
  if (cond.taste > 0) { s += (p.sweetness - 3) * cond.taste * 0.8 + (p.acidity <= 3 ? 0.5 : -0.5) * cond.taste; if (p.sweetness >= 4) reasons.push("단맛이 좋은 원두"); }
  if (cond.stomach === "sensitive") { s += (3 - p.acidity) * 0.8 + (bean.roast >= 3 ? 1 : -1); if (p.acidity <= 2) reasons.push("산미가 낮아 속에 편함"); }
  if (cond.sleep === "tired") s += (p.body - 3) * 0.6;
  if (cond.strength === "strong") s += (p.body - 3) * 0.4;
  if (cond.mode === "iced") { s += (p.acidity - 3) * 0.5; }
  const hist = (state.history || []).filter(h => h.beanId === bean.id && h.rating);
  if (hist.length) {
    const avg = hist.reduce((a, h) => a + h.rating.stars, 0) / hist.length;
    s += (avg - 3) * 0.5;
  }
  // 돌아가며 마시기: 최근에 내린 원두는 감점 (오늘 −2, 어제 −1.2, 그저께 −0.5)
  const last = (state.history || []).filter(h => h.beanId === bean.id).map(h => h.date).sort().at(-1);
  if (last) {
    const ago = Math.floor((startOfDay(today) - startOfDay(new Date(last))) / 86400000);
    const pen = { 0: 2, 1: 1.2, 2: 0.5 }[ago] || 0;
    if (pen) { s -= pen; reasons.push(ago === 0 ? "오늘 이미 마신 원두" : ago === 1 ? "어제 마신 원두" : "그저께 마신 원두"); }
  }
  // 먼저 써야 할 원두: 맛이 떨어지기 시작할 시기(25~45일차)이거나 1~2잔 남음
  if (age !== null && age >= 25 && age <= 45) { s += 0.8; reasons.push(`로스팅 ${age}일차, 맛이 떨어지기 전에 마시기`); }
  const left = Number(bean.remaining_g);
  if (bean.remaining_g !== "" && bean.remaining_g != null && left >= 15 && left < 45) { s += 0.5; reasons.push(`${left}g 남음, 먼저 소진`); }
  return { score: s, reasons, lastBrewed: last || "" };
}

function startOfDay(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

export function eligibleBeans(beans, cond) {
  const dose = cond.mode === "iced" ? 18 : 15;
  return beans.filter(b => b.remaining_g == null || b.remaining_g === "" || Number(b.remaining_g) >= dose);
}

// ---------- 레시피 선택 ----------
// 레시피 기준 분쇄 단위: 매버릭 2.0 1클릭 (레시피 파일의 grindClicksDelta가 이 단위)
export const REF_UM_PER_CLICK = 4.545;
// 공유 레시피 대부분의 기준 그라인더 (1클릭 ≈ 30µm)
export const COMANDANTE_UM_PER_CLICK = 30;

// µm → 대략적인 굵기 설명
export function grindLabel(um) {
  if (um < 500) return "가늘게 (고운 소금보다 고움)";
  if (um < 700) return "중간 가늘게 (설탕 정도)";
  if (um < 850) return "중간 (굵은 설탕 정도)";
  if (um < 1000) return "중간 굵게 (굵은 소금 정도)";
  return "굵게 (굵은 소금보다 굵음)";
}

// 드리퍼: 문자열 id(레시피 기준 드리퍼) 또는 사용자 장비 {id, name, base, grindOffsetUm}
export function resolveDripper(d) {
  return typeof d === "string" ? { id: d, base: d, grindOffsetUm: 0 } : { grindOffsetUm: 0, ...d };
}

export function recipeFits(recipe, dripper, roast, mode) {
  const d = recipe.drippers[resolveDripper(dripper).base];
  if (!d || d.fit === "no") return false;
  if (recipe.mode !== mode) return false;
  if (recipe.status === "retired") return false;
  const [lo, hi] = recipe.roastRange;
  return roast >= lo && roast <= hi;
}

export function contextKey(recipeId, dripperId, roast, taste) {
  const t = taste < 0 ? "acid" : taste > 0 ? "sweet" : "even";
  return `${recipeId}|${dripperId}|${roastBand(roast)}|${t}`;
}

export function contextStats(state, key) {
  return state.recipeStats?.[key] || { n: 0, sum: 0 };
}

export function bayesScore(stats) {
  return (PRIOR_MEAN * PRIOR_WEIGHT + stats.sum) / (PRIOR_WEIGHT + stats.n);
}

function rulePrior(recipe, dripper, cond) {
  const fam = recipe.family;
  let s = 0;
  const fit = recipe.drippers[resolveDripper(dripper).base]?.fit;
  if (fit === "best") s += 0.3;
  if (fam === "4:6" && cond.taste !== 0 && cond.time !== "short") s += 0.6;
  if (fam === "clean" && cond.taste < 0) s += 0.4 + (cond.time === "short" ? 0.3 : 0);
  if (fam === "balanced" && cond.taste === 0) s += 0.4;
  if (fam === "balanced" && cond.time === "short") s += 0.3;
  if (fam === "kalita-center" && cond.taste > 0) s += 0.5;
  if (cond.stomach === "sensitive" && (fam === "kalita-center" || fam === "4:6")) s += 0.3;
  // 드리퍼 속도: 빠르면 산미·클린 계열, 느리면 단맛·바디 계열 레시피에 약간 가점
  const speed = typeof dripper === "object" ? dripper.speed : null;
  if (speed === "fast" && cond.taste < 0 && (fam === "clean" || fam === "4:6")) s += 0.2;
  if (speed === "slow" && cond.taste > 0 && (fam === "kalita-center" || fam === "balanced" || fam === "4:6")) s += 0.2;
  if (recipe.status === "candidate") s -= 0.2;
  return s;
}

// ---------- 로스터 레시피 매칭 ----------
// 원두의 로스터(직접 입력한 글자)와 레시피의 로스터를 별칭으로 맞춘다.
const norm = s => String(s || "").toLowerCase().replace(/커피컴퍼니|커피|로스터스|로스터리|coffee|company|roasters?|roastery|[\s\-_.·]/g, "");
export function roasterOf(bean, library) {
  const b = norm(bean?.roaster);
  if (!b) return null;
  // 한 글자로 줄어드는 이름(예: "커피화" → "화")은 정확히 같을 때만 맞춘다 (화이트·평화 같은 오매칭 방지)
  const hit = a => a && (b === a || (a.length > 1 && b.includes(a)) || (b.length > 1 && a.includes(b)));
  return (library?.roasters || []).find(r => [r.name, ...(r.aliases || [])].map(norm).some(hit)) || null;
}
// "bean" = 이 원두 전용 레시피, "roaster" = 같은 로스터 레시피, null = 무관
export function roasterMatch(recipe, bean, library) {
  if (!recipe.roaster) return null;
  const ro = roasterOf(bean, library);
  if (!ro || ro.id !== recipe.roaster.id) return null;
  const procs = recipe.roaster.process || [];
  if (procs.length && bean.process && !procs.includes(bean.process)) return null; // 가공 방식 전용 레시피인데 안 맞음
  const name = norm(bean.name);
  if ((recipe.roaster.beans || []).some(k => norm(k) && name.includes(norm(k)))) return "bean";
  return procs.length && bean.process ? "process" : "roaster";
}
const ROASTER_BONUS = { bean: 1.5, process: 1.2, roaster: 1.0 };

// rng 주입 가능 (테스트용)
export function pickRecipes(library, bean, dripper, cond, state, rng = Math.random) {
  const dripperId = resolveDripper(dripper).id;
  const list = library.recipes.filter(r => recipeFits(r, dripper, bean.roast, cond.mode));
  if (!list.length) return { main: null, alt: null, explore: false };
  const scored = list.map(r => {
    const stats = contextStats(state, contextKey(r.id, dripperId, bean.roast, cond.taste));
    const match = roasterMatch(r, bean, library);
    return { recipe: r, stats, match, score: bayesScore(stats) + rulePrior(r, dripper, cond) + (ROASTER_BONUS[match] || 0) };
  }).sort((a, b) => b.score - a.score);
  const main = scored[0];
  let alt = scored[1] || null;
  let explore = false;
  if (scored.length > 1 && rng() < 0.2) {
    // 탐색: 평가가 가장 적은 레시피를 대안으로
    const rest = scored.slice(1).sort((a, b) => a.stats.n - b.stats.n);
    alt = rest[0];
    explore = true;
  }
  return { main, alt, explore };
}

// ---------- 레시피 계산 ----------
export function adjKey(beanId, recipeId, dripperId) {
  return `${beanId}|${recipeId}|${dripperId}`;
}

export function getAdjust(state, key) {
  const a = state.adjust?.[key];
  const base = { tasteShift: 0, strengthShift: 0, tempDelta: 0, grindDeltaUm: 0, bloomExtra: 0, goodStreak: 0, locked: false };
  if (!a) return base;
  // 예전 버전(클릭 단위 grindDelta) → µm로 변환
  const { grindDelta, ...rest } = a;
  return { ...base, ...rest, grindDeltaUm: rest.grindDeltaUm ?? Math.round((grindDelta || 0) * REF_UM_PER_CLICK) };
}

function splitEven(total, count) {
  const base = Math.floor(total / count);
  const arr = Array(count).fill(base);
  arr[count - 1] += total - base * count;
  return arr;
}

// grinder: {name, unit, umPerStep}. 예전 호출 호환을 위해 {umPerClick}도 받음
export function buildRecipe(recipe, bean, dripper, cond, grinder, adjust) {
  const dr = resolveDripper(dripper);
  const dripperId = dr.id;
  const d = recipe.drippers[dr.base];
  const roastKey = String(bean.roast);
  const lev = recipe.levers || {};
  const taste = clamp(cond.taste + (adjust.tasteShift || 0), -2, 2);
  const sIdx = clamp(STRENGTHS.indexOf(cond.strength) + (adjust.strengthShift || 0), 0, 2);
  const strength = STRENGTHS[sIdx];

  let temp = recipe.temp_c_by_roast[roastKey];
  if (lev.tasteDirection?.type === "tempOffset" || lev.tasteDirection?.type === "tempAndBloom") {
    temp += lev.tasteDirection.tempOffset_c?.[String(taste)] || 0;
  }
  if (cond.stomach === "sensitive") temp -= 2;
  temp += adjust.tempDelta || 0;
  temp = clamp(temp, 80, 96);

  const umPerStep = grinder?.umPerStep || grinder?.umPerClick || REF_UM_PER_CLICK;
  let um = recipe.grind_um_by_roast[roastKey] + (d.grindClicksDelta || 0) * REF_UM_PER_CLICK;
  if (lev.strength?.type === "grindOffset") um += (lev.strength.grindClicksDelta?.[strength] || 0) * REF_UM_PER_CLICK;
  um += (dr.grindOffsetUm || 0) + (adjust.grindDeltaUm || 0);
  const clicks = Math.round(um / umPerStep);

  let pours;
  const interval = lev.pourInterval_s || 45;
  if (lev.tasteDirection?.type === "firstSplit") {
    const P1 = lev.tasteDirection.phaseWater_g;
    const first = lev.tasteDirection.firstPour_g[String(taste)];
    const count = lev.strength?.pourCount?.[strength] || 2;
    const later = splitEven(lev.strength.phaseWater_g, count);
    const amounts = [first, P1 - first, ...later];
    let cum = 0;
    pours = amounts.map((g, i) => {
      cum += g;
      return { t_s: i * interval, amount_g: g, cumulative_g: cum, style: i === 0 ? "bloom" : "spiral" };
    });
  } else {
    const variant = cond.time === "short" && recipe.pourVariants?.quick ? "quick" : d.pourOverride;
    const src = recipe.pourVariants?.[variant] || recipe.pours;
    let bloomExtra = (adjust.bloomExtra || 0);
    if (lev.tasteDirection?.type === "tempAndBloom") bloomExtra += lev.tasteDirection.bloomExtra_s?.[String(taste)] || 0;
    let prev = 0;
    pours = src.map((p, i) => {
      const out = { ...p, t_s: i === 0 ? 0 : p.t_s + bloomExtra, amount_g: p.cumulative_g - prev };
      prev = p.cumulative_g;
      return out;
    });
  }
  const flat = (dr.shape || (dr.base === "Kalita101" ? "flat" : "cone")) === "flat";
  const waitDrain = lev.tasteDirection?.type === "firstSplit";
  pours = pours.map((p, k) => ({ ...p, guide: pourGuide(p, k, pours, { flat, taste, strength, waitDrain, iced: recipe.mode === "iced" }) }));
  const lastT = pours[pours.length - 1].t_s;
  const targetTime = recipe.targetTime_s + (d.targetTimeDelta_s || 0) + (adjust.bloomExtra || 0);
  return {
    recipeId: recipe.id,
    name: recipe.name,
    mode: recipe.mode,
    dripperId,
    dose_g: recipe.dose_g,
    water_g: recipe.water_g,
    ice_g: recipe.ice_g,
    temp_c: temp,
    grind_clicks: clicks,
    grind_um: Math.round(um),
    grind_unit: grinder?.unit || "클릭",
    grind_ref_clicks: Math.round(um / COMANDANTE_UM_PER_CLICK),
    grind_label: grindLabel(um),
    grinderName: grinder?.name || "",
    pours,
    targetTime_s: Math.max(targetTime, lastT + 30),
    taste,
    strength,
    finish: recipe.finish || "",
    roasterName: recipe.roaster?.name || "",
    grindEstimated: !!recipe.grind_estimated,
    poursEstimated: !!recipe.pours_estimated,
  };
}

// ---------- 푸어 방법 안내 ----------
// 단계별로 '어디에, 어떻게, 얼마나 빨리' 부을지. 드리퍼 형태(원뿔/평바닥)와 맛 방향에 따라 문구를 바꾼다.
const POUR_RATE = { bloom: 4, spiral: 5, center: 3, continuous: 5 }; // g/초 (가는 물줄기 기준)
const STYLE_NAME = { bloom: "뜸 들이기", spiral: "나선 붓기", center: "중앙 붓기", continuous: "연속 붓기" };
const round5 = x => Math.max(5, Math.round(x / 5) * 5);

export function pourGuide(p, k, pours, ctx) {
  const style = STYLE_NAME[p.style] ? p.style : "spiral";
  const last = k === pours.length - 1 && k > 0;
  const next = pours[k + 1];
  const pourSec = round5(p.amount_g / POUR_RATE[style]);
  const how = [];
  if (style === "bloom") {
    how.push(ctx.flat
      ? "중앙에서 바깥으로 작은 원을 그리며 가루 전체를 적셔요. 벽 쪽 1cm는 남기기"
      : "중앙에서 바깥으로 작은 원을 그리며 가루 전체를 적셔요. 종이 필터에는 직접 붓지 않기");
    how.push(ctx.flat ? "다 부으면 드리퍼를 살짝 흔들어 표면을 평평하게" : "다 부으면 드리퍼를 2~3번 살살 돌려 마른 가루가 없게");
    if (next) how.push(`부풀어 오르며 가스가 빠지는 동안 ${next.t_s - p.t_s}초 기다리기`);
  } else if (style === "center") {
    how.push("중앙 500원 동전 크기 안에서 작은 원으로, 물줄기를 가늘게");
    how.push("주전자 입구를 커피 표면 2~3cm 위로 낮춰 커피층을 덜 휘젓기");
  } else if (style === "continuous") {
    how.push("중앙 → 바깥 → 중앙으로 큰 나선을 그리며 끊지 않고 일정하게");
    how.push("드리퍼 안 물 높이가 일정하게 유지되는 속도로");
  } else {
    how.push(ctx.flat
      ? "벽에 닿지 않게 안쪽 2/3 안에서 작은 원을 그리며 붓기 (벽을 치면 물이 옆으로 새요)"
      : "중앙 → 바깥(벽에서 1cm 안쪽) → 중앙으로 나선을 그리며 붓기");
    how.push("주전자 입구는 커피 표면 3~5cm 위, 물줄기는 볼펜 굵기");
  }
  if (p.note) how.push(p.note);
  if (k === 1) {
    if (ctx.taste > 0) how.push("단맛 쪽: 물줄기를 조금 더 가늘고 낮게, 천천히");
    else if (ctx.taste < 0) how.push("산미 쪽: 물줄기 굵기를 일정하게, 머뭇거리지 말고");
  }
  if (ctx.waitDrain && next) how.push("다음 푸어는 커피층 위 물이 다 빠진 뒤에 (알림보다 몇 초 늦어도 괜찮아요)");
  if (last) {
    how.push(ctx.flat ? "다 부으면 드리퍼를 가볍게 톡톡 쳐서 표면을 평평하게" : "다 부으면 드리퍼를 한 번 부드럽게 돌려 커피층을 평평하게");
  }
  if (last && ctx.iced) how.push("다 빠지면 서버를 흔들어 섞고 얼음잔에 따르기");
  const pace = style === "bloom"
    ? `약 ${pourSec}초 안에 ${p.amount_g}g`
    : `약 ${pourSec}초 동안 ${p.amount_g}g (초당 ${POUR_RATE[style]}g 안팎)`;
  return { name: STYLE_NAME[style], pace, how };
}

// ---------- 학습 ----------
// 평가 1건 → 다음 추출 보정 (한 번에 레버 하나)
const STEP_UM = 25; // 분쇄 보정 1회 = 25µm (매버릭 약 5클릭)
export function learnFromRating(adjust, rating, built, recipe) {
  const a = { grindDeltaUm: 0, ...adjust };
  const firstSplit = recipe.levers?.tasteDirection?.type === "firstSplit";
  a.goodStreak = rating.stars >= 4 ? (a.goodStreak || 0) + 1 : 0;
  if (a.goodStreak >= 3) a.locked = true;
  if (rating.stars <= 2) a.locked = false;
  if (a.locked) return { adjust: a, change: "최근 3회 연속 좋음 → 현재 설정 고정" };

  const t = rating.actualTime_s;
  const target = built.targetTime_s;
  let change = null;
  if (t && t > target + 30) { a.grindDeltaUm += STEP_UM; change = `추출이 느렸음 → 분쇄 ${STEP_UM}µm 굵게`; }
  else if (t && t < target - 30) { a.grindDeltaUm -= STEP_UM; change = `추출이 빨랐음 → 분쇄 ${STEP_UM}µm 가늘게`; }
  else if (rating.bitter === "strong") { a.grindDeltaUm += STEP_UM; change = `쓴맛·떫음 → 분쇄 ${STEP_UM}µm 굵게`; }
  else if (rating.acidity === "high") {
    if (firstSplit && built.taste < 2) { a.tasteShift += 1; change = "산미 과함 → 첫 푸어 줄임(단맛 쪽 1칸)"; }
    else { a.tempDelta -= 1; change = "산미 과함 → 온도 1°C 낮춤"; }
  } else if (rating.acidity === "low") {
    if (firstSplit && built.taste > -2) { a.tasteShift -= 1; change = "산미 부족 → 첫 푸어 늘림(산미 쪽 1칸)"; }
    else { a.tempDelta += 1; change = "산미 부족 → 온도 1°C 높임"; }
  } else if (rating.sweetness === "low") {
    if (firstSplit && built.taste < 2) { a.tasteShift += 1; change = "단맛 부족 → 첫 푸어 줄임(단맛 쪽 1칸)"; }
    else { a.bloomExtra += 10; change = "단맛 부족 → 뜸 10초 늘림"; }
  } else if (rating.sweetness === "high") {
    if (firstSplit && built.taste > -2) { a.tasteShift -= 1; change = "단맛 과함 → 첫 푸어 늘림(산미 쪽 1칸)"; }
    else { a.tempDelta += 1; change = "단맛 과함 → 온도 1°C 높여 산미 살리기"; }
  } else if (rating.strength === "weak") {
    if (firstSplit && built.strength !== "strong") { a.strengthShift += 1; change = "연함 → 후반 푸어 1회 추가"; }
    else { a.grindDeltaUm -= STEP_UM; change = `연함 → 분쇄 ${STEP_UM}µm 가늘게`; }
  } else if (rating.strength === "strong") {
    if (firstSplit && built.strength !== "light") { a.strengthShift -= 1; change = "진함 → 후반 푸어 1회 줄임"; }
    else { a.grindDeltaUm += STEP_UM; change = `진함 → 분쇄 ${STEP_UM}µm 굵게`; }
  }
  a.tempDelta = clamp(a.tempDelta, -4, 4);
  a.grindDeltaUm = clamp(a.grindDeltaUm, -150, 150);
  a.tasteShift = clamp(a.tasteShift, -2, 2);
  a.strengthShift = clamp(a.strengthShift, -2, 2);
  a.bloomExtra = clamp(a.bloomExtra, 0, 30);
  return { adjust: a, change };
}

export function recordRating(state, brew, rating, recipe) {
  const s = structuredClone(state);
  const key = contextKey(brew.built.recipeId, brew.built.dripperId, brew.roast, brew.cond.taste);
  s.recipeStats ??= {};
  const st = s.recipeStats[key] || { n: 0, sum: 0 };
  s.recipeStats[key] = { n: st.n + 1, sum: st.sum + rating.stars };
  s.adjust ??= {};
  const ak = adjKey(brew.beanId, brew.built.recipeId, brew.built.dripperId);
  const prevAdjust = s.adjust[ak] ? structuredClone(s.adjust[ak]) : null;
  const { adjust, change } = learnFromRating(getAdjust(s, ak), rating, brew.built, recipe);
  s.adjust[ak] = adjust;
  const h = s.history.find(x => x.id === brew.id);
  // 삭제할 때 되돌릴 수 있도록 이 평가가 바꾼 것을 함께 저장
  if (h) { h.rating = rating; h.learned = change; h.undo = { statsKey: key, adjKey: ak, prevAdjust, appliedAdjust: structuredClone(adjust) }; }
  return { state: s, change };
}

// 기록 삭제: 점수·학습 보정·원두 남은 양을 되돌린다
export function deleteBrew(state, brewId) {
  const s = structuredClone(state);
  const h = s.history.find(x => x.id === brewId);
  if (!h) return { state: s, reverted: [] };
  const reverted = [];
  if (h.rating) {
    const key = h.undo?.statsKey || contextKey(h.built.recipeId, h.built.dripperId, h.roast, h.cond?.taste ?? 0);
    const st = s.recipeStats?.[key];
    if (st) {
      const n = st.n - 1, sum = st.sum - h.rating.stars;
      if (n <= 0) delete s.recipeStats[key]; else s.recipeStats[key] = { n, sum };
      reverted.push("레시피 점수");
    }
    // 학습 보정은 이 평가 뒤에 같은 원두·레시피·드리퍼 평가가 없을 때만 되돌린다
    const u = h.undo;
    if (u && JSON.stringify(s.adjust?.[u.adjKey]) === JSON.stringify(u.appliedAdjust)) {
      if (u.prevAdjust) s.adjust[u.adjKey] = u.prevAdjust; else delete s.adjust[u.adjKey];
      if (h.learned) reverted.push("레시피 보정");
    }
  }
  const bean = s.beans?.find(b => b.id === h.beanId);
  if (bean && bean.remaining_g !== "" && bean.remaining_g != null && h.built?.dose_g) {
    bean.remaining_g = Number(bean.remaining_g) + h.built.dose_g;
    reverted.push(`원두 ${h.built.dose_g}g`);
  }
  s.history = s.history.filter(x => x.id !== brewId);
  return { state: s, reverted };
}

// 레시피 전체 평균 (베스트 레시피 표시용)
export function recipeLeaderboard(state, library) {
  const agg = {};
  for (const h of state.history || []) {
    if (!h.rating) continue;
    const k = h.built.recipeId;
    agg[k] ??= { n: 0, sum: 0 };
    agg[k].n++; agg[k].sum += h.rating.stars;
  }
  return library.recipes.map(r => {
    const a = agg[r.id] || { n: 0, sum: 0 };
    return { id: r.id, name: r.name, status: r.status, n: a.n, avg: a.n ? a.sum / a.n : null, score: bayesScore(a) };
  }).sort((x, y) => y.score - x.score);
}
