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

// 영어 라벨 → 한국어
p = parseBeanText(`ONYX COFFEE LAB
KENYA NYERI
SL28 / SL34
Washed
Light Roast - Juicy, bright, medium body
Notes: Black Currant, Hibiscus, Honey, Dark Chocolate
Roast Date: 11/24/2026
12 oz / 340g`, today);
assert.equal(p.name, "케냐 니에리 SL28");
assert.equal(p.process, "washed", "꿀(honey) 노트가 허니 가공으로 잡히면 안 됨");
assert.equal(p.roast, 1, "medium body가 미디엄 배전으로 잡히면 안 됨");
assert.equal(p.roastDate, "2026-11-24");
assert.equal(p.remaining_g, 340);
assert.equal(p.roaster, "ONYX COFFEE LAB");
assert.equal(p.notes, "히비스커스, 블랙커런트, 꿀, 다크초콜릿");

// 스페인어 라벨
p = parseBeanText(`Café de Colombia - Huila
Variedad: Pink Bourbon
Proceso: Lavado
Tueste medio-claro
Notas: Durazno, Panela, Frutos rojos
Fecha de tueste: 2026-11-19`, today);
assert.equal(p.name, "콜롬비아 우일라 핑크 부르봉");
assert.equal(p.process, "washed");
assert.equal(p.roast, 2);
assert.equal(p.roastDate, "2026-11-19");
assert.match(p.notes, /복숭아/); assert.match(p.notes, /흑설탕/); assert.match(p.notes, /베리/);

// 일본어 라벨 (AI 인식 결과나 일본어 OCR 텍스트)
p = parseBeanText("エチオピア グジ ナチュラル 浅煎り ブルーベリー ジャスミン", today);
assert.equal(p.name, "에티오피아 구지");
assert.equal(p.process, "natural"); assert.equal(p.roast, 1);
assert.equal(p.notes, "자스민, 블루베리");

// 허니 가공은 명시적일 때만
assert.equal(parseBeanText("Costa Rica Tarrazu Yellow Honey", today).process, "honey");
assert.equal(parseBeanText("Process: Honey", today).process, "honey");
assert.equal(parseBeanText("Notes: honey, lemon", today).process, undefined);

// 여러 장 합치기: 앞장 값 유지, 노트 합집합
const m = mergeParsed([{ name: "케냐 니에리", notes: "블랙커런트" }, { roast: 2, notes: "자몽, 꿀" }, { name: "다른 이름", roastDate: "2026-11-25" }]);
assert.equal(m.name, "케냐 니에리"); assert.equal(m.roast, 2); assert.equal(m.roastDate, "2026-11-25");
assert.equal(m.notes, "블랙커런트, 자몽, 꿀");

console.log("all beanParse tests passed");
import { translateNotes, translateOrigin } from "../app/beanParse.js";
assert.equal(translateNotes("Jasmine, peach, Kochere sweetness, honey"), "자스민, 복숭아, Kochere sweetness, 꿀");
assert.equal(translateNotes("레몬, lemon, 꿀"), "레몬, 꿀");
assert.equal(translateOrigin("Ethiopia"), "에티오피아");
assert.equal(translateOrigin("Narnia"), "Narnia");
console.log("translate tests passed");
import { detectBlend } from "../app/beanParse.js";
const d0 = new Date("2026-11-29T12:00:00");
let b = parseBeanText("MOMOS HOUSE BLEND\nBrazil 60% / Ethiopia 40%\nMedium-Dark\nNotes: milk chocolate, nutty", d0);
assert.equal(b.type, "blend"); assert.equal(b.name, "하우스 블렌드"); assert.equal(b.origin, "브라질 60%, 에티오피아 40%"); assert.equal(b.roast, 4);
b = parseBeanText("블렌드\n브라질 산토스 50%, 콜롬비아 30%, 에티오피아 20%", d0);
assert.equal(b.type, "blend"); assert.equal(b.name, "블렌드 (브라질·콜롬비아·에티오피아)");
assert.equal(b.origin, "브라질 50%, 콜롬비아 30%, 에티오피아 20%");
b = parseBeanText("ESPRESSO BLEND\nColombia, Guatemala", d0);
assert.equal(b.name, "에스프레소 블렌드"); assert.equal(b.origin, "콜롬비아, 과테말라");
b = parseBeanText("40% 에티오피아 + 60% 브라질", d0);
assert.equal(b.type, "blend", "비율이 2개 이상이면 블렌드 표기 없어도 블렌드"); assert.equal(b.origin, "브라질 60%, 에티오피아 40%");
b = parseBeanText("오늘의 블렌드 '선데이'\n과테말라 · 에티오피아 · 브라질", d0);
assert.equal(b.type, "blend"); assert.equal(b.name, "오늘의 블렌드 '선데이'");
// 싱글은 그대로
b = parseBeanText("Ethiopia Yirgacheffe\nPacked in Panama", d0);
assert.equal(b.type, "single"); assert.equal(b.name, "에티오피아 예가체프");
assert.equal(parseBeanText("Kenya Nyeri", d0).type, "single");
assert.equal(detectBlend("Colombia Huila"), null);
// 여러 장: 앞면 이름 + 뒷면 구성
const mg = mergeParsed([parseBeanText("SUNDAY BLEND", d0), parseBeanText("Brazil 70% Kenya 30%", d0)]);
assert.equal(mg.type, "blend"); assert.equal(mg.name, "SUNDAY 블렌드");
assert.equal(translateOrigin("Brazil 60%, Ethiopia 40%"), "브라질 60%, 에티오피아 40%");
console.log("blend tests passed");
