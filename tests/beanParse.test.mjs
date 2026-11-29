// node tests/beanParse.test.mjs
import assert from "node:assert/strict";
import { parseBeanText, parseRoastDate, mergeParsed } from "../app/beanParse.js";

const today = new Date("2026-11-29T12:00:00");

const kor = `모모스커피 로스터리
에티오피아 예가체프 코체레
가공방식: 워시드
로스팅 포인트: 라이트
컵노트: 자스민, 베르가못, 레몬, 꿀
로스팅일자 2026.11.20
유통기한 2027.05.20
200g`;
let p = parseBeanText(kor, today);
assert.equal(p.name, "에티오피아 예가체프");
assert.equal(p.origin, "에티오피아");
assert.equal(p.process, "washed");
assert.equal(p.roast, 1);
assert.equal(p.roastDate, "2026-11-20");
assert.equal(p.remaining_g, 200);
assert.match(p.notes, /자스민/); assert.match(p.notes, /레몬/); assert.match(p.notes, /꿀/);
assert.equal(p.roaster, "모모스커피 로스터리");
assert.equal(p.acidity, 4);

const eng = `COLOMBIA HUILA
Natural process
Medium Roast
Tasting notes: Red grape, Caramel, Milk chocolate
Roasted on 11/18/26 ... Best before 2027-02-18
Net wt 250g`;
p = parseBeanText(eng, today);
assert.equal(p.name, "콜롬비아 우일라");
assert.equal(p.process, "natural");
assert.equal(p.roast, 3);
assert.match(p.notes, /포도/); assert.match(p.notes, /캐러멜/); assert.match(p.notes, /초콜릿/);
assert.equal(p.remaining_g, 250);
assert.equal(p.roastDate, "2026-11-18");

// 날짜: 미래(유통기한) 제외, 키워드 근처 우선, 연도 없는 날짜
assert.equal(parseRoastDate("제조 2026-10-01 로스팅 26.11.25 유통 2027.11.25", today), "2026-11-25");
assert.equal(parseRoastDate("ROAST DATE 11.21", today), "2026-11-21");
assert.equal(parseRoastDate("2027.01.01", today), null);
assert.equal(parseRoastDate("2026년 11월 22일 로스팅", today), "2026-11-22");

// 배전도 우선순위
assert.equal(parseBeanText("미디엄 다크 로스트", today).roast, 4);
assert.equal(parseBeanText("Medium-Light", today).roast, 2);
assert.equal(parseBeanText("다크 초콜릿 노트, 미디엄", today).roast, 3);
assert.equal(parseBeanText("Dark chocolate, medium-dark", today).roast, 4);
assert.equal(parseBeanText("무산소 내추럴", today).process, "other");
assert.equal(parseBeanText("인도네시아 만델링", today).origin, "인도네시아");

// 여러 장 합치기: 앞장 값 유지, 노트 합집합
const m = mergeParsed([{ name: "케냐 니에리", notes: "블랙커런트" }, { roast: 2, notes: "자몽, 꿀" }, { name: "다른 이름", roastDate: "2026-11-25" }]);
assert.equal(m.name, "케냐 니에리"); assert.equal(m.roast, 2); assert.equal(m.roastDate, "2026-11-25");
assert.equal(m.notes, "블랙커런트, 자몽, 꿀");

console.log("all beanParse tests passed");
