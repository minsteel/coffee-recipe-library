// node tests/engine.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  effectiveCondition, pickRecipes, buildRecipe, getAdjust, learnFromRating, recordRating,
  scoreBean, recipeFits,
} from "../app/engine.js";

const lib = JSON.parse(readFileSync(new URL("../library.json", import.meta.url)));
const R = id => lib.recipes.find(r => r.id === id);
const settings = { umPerClick: 4.545 };
const bean = { id: "b1", name: "예가체프", roast: 1, roastDate: "2026-11-15", remaining_g: 200 };
const base = { mode: "hot", sleep: "normal", stomach: "ok", taste: 0, strength: "normal", time: "long", dripper: "A27" };
const noAdj = getAdjust({}, "x");
const state0 = { history: [], recipeStats: {}, adjust: {} };

// 4:6 맛 방향 배분
for (const [taste, first] of [[-2, 60], [0, 45], [2, 30]]) {
  const b = buildRecipe(R("F1-46-method"), bean, "A27", { ...base, taste }, settings, noAdj);
  assert.equal(b.pours[0].amount_g, first);
  assert.equal(b.pours[1].cumulative_g, 90);
  assert.equal(b.pours.at(-1).cumulative_g, 225);
}
// 4:6 농도 = 후반 푸어 횟수
for (const [strength, n] of [["light", 3], ["normal", 4], ["strong", 5]]) {
  const b = buildRecipe(R("F1-46-method"), bean, "A27", { ...base, strength }, settings, noAdj);
  assert.equal(b.pours.length, n, strength);
  assert.equal(b.pours.at(-1).cumulative_g, 225);
}
// 클릭 환산 + 칼리타 보정
const a27 = buildRecipe(R("F2-balanced-4pour"), bean, "A27", base, settings, noAdj);
assert.equal(a27.grind_clicks, 154);
const kal = buildRecipe(R("F2-balanced-4pour"), bean, "Kalita101", base, settings, noAdj);
assert.equal(kal.grind_clicks, 165);
assert.equal(kal.pours.length, 3, "칼리타는 3푸어");
// 5분 모드
assert.equal(buildRecipe(R("F2-balanced-4pour"), bean, "A27", { ...base, time: "short" }, settings, noAdj).pours.length, 3);
// 아이스
const iced = buildRecipe(R("F5-flash-iced"), bean, "A27", { ...base, mode: "iced", taste: 2 }, settings, noAdj);
assert.equal(iced.ice_g, 100); assert.equal(iced.pours[0].amount_g, 23); assert.equal(iced.pours.at(-1).cumulative_g, 170);
// 속 예민 → 단맛 쪽 + 온도 -2
const c = effectiveCondition({ ...base, stomach: "sensitive" });
assert.equal(c.taste, 1);
assert.equal(buildRecipe(R("F2-balanced-4pour"), bean, "A27", c, settings, noAdj).temp_c, 91);
// 호환 필터
assert.equal(recipeFits(R("F3-clean-2pour"), "Kalita101", 1, "hot"), false);
assert.equal(recipeFits(R("F4-kalita-3hole"), "A27", 3, "hot"), false);
assert.equal(recipeFits(R("F5-flash-iced"), "A27", 3, "hot"), false);
// 추천: 칼리타 + 단맛 → F4, 아이스 → F5
const noExplore = () => 0.99;
const dark = { ...bean, id: "b2", roast: 3 };
assert.equal(pickRecipes(lib, dark, "Kalita101", { ...base, taste: 2, dripper: "Kalita101" }, state0, noExplore).main.recipe.id, "F4-kalita-3hole");
assert.equal(pickRecipes(lib, bean, "A27", { ...base, mode: "iced" }, state0, noExplore).main.recipe.id, "F5-flash-iced");
assert.equal(pickRecipes(lib, bean, "A27", { ...base, taste: -2 }, state0, noExplore).main.recipe.id, "F1-46-method");
assert.equal(pickRecipes(lib, bean, "A27", { ...base, taste: -2 }, state0, () => 0).explore, true);
// 원두: 속 예민하면 다크 쪽 선호
const light = scoreBean(bean, { ...c }, state0, new Date("2026-11-29")).score;
const darker = scoreBean({ ...bean, roast: 4 }, { ...c }, state0, new Date("2026-11-29")).score;
assert.ok(darker > light);

// 학습: 산미 과함 → 4:6이면 첫 푸어 줄임
const built = buildRecipe(R("F1-46-method"), bean, "A27", base, settings, noAdj);
let out = learnFromRating(noAdj, { stars: 3, acidity: "high", sweetness: "ok", bitter: "none", strength: "ok", actualTime_s: 210 }, built, R("F1-46-method"));
assert.equal(out.adjust.tasteShift, 1);
assert.equal(buildRecipe(R("F1-46-method"), bean, "A27", base, settings, out.adjust).pours[0].amount_g, 38);
// 추출 느림이 최우선 → 분쇄 굵게
out = learnFromRating(noAdj, { stars: 2, acidity: "high", bitter: "strong", actualTime_s: 400 }, built, R("F1-46-method"));
assert.equal(out.adjust.grindDeltaUm, 25); assert.equal(out.adjust.tasteShift, 0);
// 3연속 4점 이상이면 고정
let adj = noAdj;
for (let i = 0; i < 3; i++) adj = learnFromRating(adj, { stars: 5, acidity: "high", actualTime_s: 210 }, built, R("F1-46-method")).adjust;
assert.equal(adj.locked, true);
// recordRating: 점수 누적 + 보정 저장
const brew = { id: "h1", beanId: "b1", roast: 1, cond: base, built };
const st = { ...state0, history: [{ ...brew }] };
const rec = recordRating(st, brew, { stars: 4, acidity: "low", actualTime_s: 210 }, R("F1-46-method"));
assert.deepEqual(Object.values(rec.state.recipeStats)[0], { n: 1, sum: 4 });
assert.equal(rec.state.adjust["b1|F1-46-method|A27"].tasteShift, -1);
assert.ok(rec.state.history[0].rating);
// 사용자 장비: 새 드리퍼를 기준 드리퍼에 매핑 + 개별 보정, 다른 그라인더 단위
const v60 = { id: "d-v60", name: "하리오 V60", base: "A27", grindOffsetUm: -25 };
const comandante = { name: "코만단테 C40", unit: "클릭", umPerStep: 30 };
const bv = buildRecipe(R("F2-balanced-4pour"), bean, v60, base, comandante, noAdj);
assert.equal(bv.grind_um, 675); assert.equal(bv.grind_clicks, 23); assert.equal(bv.dripperId, "d-v60");
assert.equal(recipeFits(R("F4-kalita-3hole"), { id: "d-wave", base: "Kalita101" }, 3, "hot"), true);
assert.equal(pickRecipes(lib, bean, v60, { ...base, taste: -2 }, state0, noExplore).main.recipe.id, "F1-46-method");
// 예전 클릭 단위 보정값 → µm 변환
assert.equal(getAdjust({ adjust: { k: { grindDelta: 5 } } }, "k").grindDeltaUm, 23);
assert.equal(st.history[0].rating, undefined, "원본 state 불변");

console.log("all engine tests passed");
import { beanProfile } from "../app/engine.js";
assert.deepEqual(beanProfile({ roast: 3, type: "blend" }), { acidity: 2, sweetness: 4, body: 4 });
assert.deepEqual(beanProfile({ roast: 3, type: "blend", acidity: 5 }), { acidity: 5, sweetness: 4, body: 4 });
assert.deepEqual(beanProfile({ roast: 3 }), { acidity: 3, sweetness: 4, body: 3 });
console.log("blend profile tests passed");
// 돌아가며 추천: 어제 마신 원두 감점, 소진 임박·오래된 원두 가점
{
  const now = new Date("2026-12-02T08:00:00");
  const A = { id: "A", roast: 3, roastDate: "2026-11-20", remaining_g: 200 };
  const B = { id: "B", roast: 3, roastDate: "2026-11-20", remaining_g: 200 };
  const st = { history: [{ id: "h", beanId: "A", date: "2026-12-01T08:00:00", built: {} }] };
  const cond = { ...base };
  const sa = scoreBean(A, cond, st, now), sb = scoreBean(B, cond, st, now);
  assert.ok(sb.score > sa.score, "어제 마신 A보다 B가 높아야 함");
  assert.ok(sa.reasons.includes("어제 마신 원두"));
  const old = scoreBean({ ...B, roastDate: "2026-11-02" }, cond, {}, now); // 30일차
  assert.ok(old.reasons.some(r => r.includes("맛이 떨어지기 전에")));
  const low = scoreBean({ ...B, remaining_g: 30 }, cond, {}, now);
  assert.ok(low.score > scoreBean(B, cond, {}, now).score);
  console.log("rotation tests passed");
}
// 5단계 맛 평가: '약간 약함', '강함(좋음)'은 레시피를 바꾸지 않음
{
  const b46 = buildRecipe(R("F1-46-method"), bean, "A27", base, settings, noAdj);
  for (const v of ["slightly_low", "strong_good"]) {
    assert.equal(learnFromRating(noAdj, { stars: 4, acidity: v, sweetness: v, actualTime_s: 210 }, b46, R("F1-46-method")).change, null, v);
  }
  assert.equal(learnFromRating(noAdj, { stars: 3, sweetness: "high", actualTime_s: 210 }, b46, R("F1-46-method")).adjust.tasteShift, -1);
}
// 기록 삭제 → 점수·보정·남은 양 복구
{
  const { deleteBrew } = await import("../app/engine.js");
  const b46 = buildRecipe(R("F1-46-method"), bean, "A27", base, settings, noAdj);
  const brew = { id: "x1", beanId: "b1", roast: 1, cond: base, built: b46 };
  let st = { history: [brew], recipeStats: {}, adjust: {}, beans: [{ id: "b1", remaining_g: 185 }] };
  st = recordRating(st, brew, { stars: 2, acidity: "high", actualTime_s: 210 }, R("F1-46-method")).state;
  assert.equal(st.adjust["b1|F1-46-method|A27"].tasteShift, 1);
  const del = deleteBrew(st, "x1");
  assert.equal(del.state.history.length, 0);
  assert.deepEqual(del.state.recipeStats, {});
  assert.equal(del.state.adjust["b1|F1-46-method|A27"], undefined);
  assert.equal(del.state.beans[0].remaining_g, 200);
  // 이후 평가가 있으면 보정은 유지
  const brew2 = { ...brew, id: "x2" };
  let st2 = { history: [brew, brew2], recipeStats: {}, adjust: {}, beans: [] };
  st2 = recordRating(st2, brew, { stars: 2, acidity: "high", actualTime_s: 210 }, R("F1-46-method")).state;
  st2 = recordRating(st2, brew2, { stars: 2, acidity: "high", actualTime_s: 210 }, R("F1-46-method")).state;
  const d2 = deleteBrew(st2, "x1");
  assert.equal(d2.state.adjust["b1|F1-46-method|A27"].tasteShift, 2);
  assert.equal(Object.values(d2.state.recipeStats)[0].n, 1);
  console.log("rating scale + delete tests passed");
}

// 단계별 붓는 방법 안내
{
  const b = buildRecipe(R("F1-46-method"), bean, "A27", { ...base, taste: 2 }, settings, noAdj);
  assert.ok(b.pours.every(p => p.guide && p.guide.how.length >= 2 && p.guide.pace));
  assert.equal(b.pours[0].guide.name, "뜸 들이기");
  assert.ok(b.pours[0].guide.how.some(t => t.includes("물이 다 빠진 뒤")), "4:6은 물 빠짐 기다리기");
  assert.ok(b.pours[1].guide.how.some(t => t.startsWith("단맛 쪽")));
  assert.ok(b.pours.at(-1).guide.how.some(t => t.includes("돌려")), "원뿔형 마무리 스월");
  const k = buildRecipe(R("F4-kalita-3hole"), bean, { id: "Kalita101", base: "Kalita101", shape: "flat" }, { ...base, dripper: "Kalita101" }, settings, noAdj);
  assert.equal(k.pours[1].guide.name, "중앙 붓기");
  assert.ok(k.pours.at(-1).guide.how.some(t => t.includes("톡톡")), "평바닥 마무리");
  const ice = buildRecipe(R("F5-flash-iced"), bean, "A27", { ...base, mode: "iced" }, settings, noAdj);
  assert.ok(ice.pours.at(-1).guide.how.some(t => t.includes("얼음잔")));
}
console.log("pour guide ok");

// 로스터 레시피 매칭
{
  const { roasterOf, roasterMatch } = await import("../app/engine.js");
  const fr = { ...R("F2-balanced-4pour"), id: "fritz-test", status: "candidate", roaster: { id: "fritz", name: "프릳츠", beans: ["올드독"] } };
  const lib2 = { ...lib, recipes: [...lib.recipes, fr] };
  assert.equal(roasterOf({ roaster: "프릳츠 커피 컴퍼니" }, lib2)?.id, "fritz");
  assert.equal(roasterOf({ roaster: "Momos Coffee" }, lib2)?.id, "momos");
  assert.equal(roasterOf({ roaster: "클레멘토" }, lib2)?.id, "clarimento");
  assert.equal(roasterOf({ roaster: "테라로사" }, lib2), null);
  assert.equal(roasterOf({ roaster: "로스터리화" }, lib2)?.id, "coffeehwa");
  assert.equal(roasterOf({ roaster: "커피화 로스터스" }, lib2)?.id, "coffeehwa");
  assert.equal(roasterOf({ roaster: "Coffee Hwa" }, lib2)?.id, "coffeehwa");
  assert.equal(roasterOf({ roaster: "평화커피" }, lib2), null);
  assert.equal(roasterOf({ roaster: "화이트 로스터리" }, lib2), null);
  // 클라리멘토 톤(코지·블룸 / 쥬시·이그조틱)으로 레시피 고르기
  const cl = { ...bean, roast: 2, roaster: "클라리멘토" };
  assert.equal(roasterMatch(R("clarimento-v60-hot-cozy-bloom"), { ...cl, name: "에메랄드 블룸" }, lib), "bean");
  assert.equal(roasterMatch(R("clarimento-v60-hot"), { ...cl, name: "핑크 이그조틱" }, lib), "bean");
  assert.equal(roasterMatch(R("clarimento-v60-hot"), { ...cl, name: "오렌지 코지" }, lib), "roaster");
  // 커피화 가공 방식 레시피
  const hw = { ...bean, roast: 1, roaster: "커피화", name: "케냐 이아가즈" };
  assert.equal(roasterMatch(R("coffeehwa-washed-hot"), { ...hw, process: "washed" }, lib), "process");
  assert.equal(roasterMatch(R("coffeehwa-washed-hot"), { ...hw, process: "natural" }, lib), null);
  assert.equal(roasterMatch(R("coffeehwa-v60-basic-hot"), { ...hw, process: "natural" }, lib), "roaster");
  assert.equal(roasterMatch(fr, { name: "올드독 블렌드", roaster: "프릳츠" }, lib2), "bean");
  assert.equal(roasterMatch(fr, { name: "에티오피아", roaster: "Fritz" }, lib2), "roaster");
  assert.equal(roasterMatch(fr, { name: "올드독", roaster: "모모스" }, lib2), null);
  const fb = { ...bean, roast: 3, name: "올드독", roaster: "프릳츠" };
  const p = pickRecipes(lib2, fb, "A27", base, state0, () => 0.9);
  assert.equal(p.main.recipe.id, "fritz-test", "로스터 레시피가 1순위");
  const other = pickRecipes(lib2, { ...fb, roaster: "테라로사" }, "A27", base, state0, () => 0.9);
  assert.notEqual(other.main.recipe.id, "fritz-test");
}
console.log("roaster match ok");

// 가공 방식별 로스터 레시피 (합성 레시피로 테스트)
{
  const { roasterMatch } = await import("../app/engine.js");
  const nat = { ...R("clarimento-v60-hot"), id: "nat-test", roaster: { id: "clarimento", name: "클라리멘토", beans: [], process: ["natural"] } };
  const b = { ...bean, roast: 2, name: "에티오피아", roaster: "클라리멘토" };
  assert.equal(roasterMatch(nat, { ...b, process: "natural" }, lib), "process");
  assert.equal(roasterMatch(nat, { ...b, process: "washed" }, lib), null);
  assert.equal(roasterMatch(nat, { ...b, process: "" }, lib), "roaster");
  const p = pickRecipes(lib, { ...b, process: "washed" }, "A27", base, state0, () => 0.9);
  assert.equal(p.main.recipe.roaster?.id, "clarimento", "클라리멘토 원두 → 클라리멘토 공식 레시피");
  const t1 = pickRecipes(lib, { ...b, name: "에메랄드 블룸" }, "A27", base, state0, () => 0.9);
  assert.ok(t1.main.recipe.roaster.beans.includes("블룸"), "블룸 원두 → 코지/블룸 레시피");
  const t2 = pickRecipes(lib, { ...b, name: "핑크 이그조틱" }, "A27", { ...base, mode: "iced" }, state0, () => 0.9);
  assert.ok(t2.main.recipe.roaster.beans.includes("이그조틱") && t2.main.recipe.mode === "iced", "이그조틱 아이스 → 쥬시/이그조틱 아이스 레시피");
}
console.log("process match ok");
