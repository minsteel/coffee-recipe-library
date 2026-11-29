// 원두 봉투 사진의 글자(OCR 결과) → 원두 정보
// 인식이 불완전해도 찾은 것만 채운다.

const ORIGINS = [
  ["에티오피아", /에티오피아|ethiopia/i], ["케냐", /케냐|kenya/i], ["콜롬비아", /콜롬비아|colombia/i],
  ["브라질", /브라질|brazil/i], ["과테말라", /과테말라|guatemala/i], ["코스타리카", /코스타리카|costa\s*rica/i],
  ["파나마", /파나마|panama/i], ["온두라스", /온두라스|honduras/i], ["엘살바도르", /엘\s*살바도르|el\s*salvador/i],
  ["니카라과", /니카라과|nicaragua/i], ["페루", /페루|peru\b/i], ["볼리비아", /볼리비아|bolivia/i],
  ["에콰도르", /에콰도르|ecuador/i], ["멕시코", /멕시코|mexico/i], ["르완다", /르완다|rwanda/i],
  ["부룬디", /부룬디|burundi/i], ["탄자니아", /탄자니아|tanzania/i], ["우간다", /우간다|uganda/i],
  ["예멘", /예멘|yemen/i], ["인도네시아", /인도네시아|indonesia/i], ["수마트라", /수마트라|sumatra/i],
  ["인도", /(^|[^네])인도(?!네)|\bindia\b/i], ["베트남", /베트남|vietnam/i], ["중국 윈난", /윈난|yunnan/i],
  ["파푸아뉴기니", /파푸아|papua/i], ["하와이 코나", /코나|kona\b/i], ["자메이카", /자메이카|jamaica/i],
];
const REGIONS = [
  ["예가체프", /예가체프|예가체페|yirga\s*che(ff|f)e/i], ["시다마", /시다마|시다모|sidam[ao]/i], ["구지", /구지|guji/i],
  ["하라", /하라르?|harrar?/i], ["게이샤", /게이샤|g[ea]isha|gesha/i], ["안티구아", /안티구아|antigua/i],
  ["우일라", /우일라|huila/i], ["나리뇨", /나리뇨|nari[nñ]o/i], ["세하도", /세하도|cerrado/i], ["산토스", /산토스|santos/i],
  ["타라주", /타라주|tarraz[uú]/i], ["보케테", /보케테|boquete/i], ["니에리", /니에리|nyeri/i], ["키리냐가", /키리냐가|kirinyaga/i],
  ["만델링", /만델링|mandheling/i], ["모카", /모카|mocha/i], ["우에우에테낭고", /우에우에|huehue/i],
];
const ROASTS = [ // 긴 표현부터 검사
  [4, /미디엄\s*다크|medium[\s-]*dark|중강배전|풀\s*시티|full\s*city/i],
  [2, /미디엄\s*라이트|medium[\s-]*light|약중배전|하이\s*로스트|high\s*roast/i],
  [5, /다크|dark|강배전|프렌치|french|이탈리안|italian/i],
  [1, /라이트|light|약배전|시나몬|cinnamon|노르딕|nordic/i],
  [3, /미디엄|medium|중배전|시티\s*로스트|city\s*roast/i],
];
const PROCESSES = [
  ["other", /무산소|애너로빅|anaerobic|카보닉|carbonic|발효|ferment|인퓨즈|infused/i],
  ["honey", /허니|honey|펄프드\s*내추럴|pulped\s*natural/i],
  ["natural", /내추럴|내츄럴|natural|건식|dry\s*process/i],
  ["washed", /워시드|워시|washed|수세식|습식|wet\s*process|fully\s*washed/i],
];
const FLAVORS = [
  ["자스민", /자스민|재스민|jasmine/i], ["꽃향", /꽃|플로럴|floral/i], ["베르가못", /베르가못|bergamot/i],
  ["레몬", /레몬|lemon/i], ["라임", /라임|lime/i], ["오렌지", /오렌지|orange/i], ["자몽", /자몽|grapefruit/i],
  ["시트러스", /시트러스|citrus/i], ["복숭아", /복숭아|peach/i], ["살구", /살구|apricot/i], ["사과", /사과|apple/i],
  ["배", /(^|\s)배(\s|,|$)|\bpear\b/i], ["포도", /포도|grape(?!fruit)/i], ["체리", /체리|cherry/i],
  ["딸기", /딸기|strawberry/i], ["블루베리", /블루베리|blueberry/i], ["라즈베리", /라즈베리|raspberry/i],
  ["베리", /(?<!블루|라즈)베리|(?<!blue|rasp|straw)berr(y|ies)/i], ["열대과일", /열대|트로피컬|tropical|망고|mango|파인애플|pineapple|패션후르츠|passion/i],
  ["와인", /와인|wine|winey/i], ["꿀", /꿀|honey\s*sweet/i], ["흑설탕", /흑설탕|brown\s*sugar/i],
  ["캐러멜", /캐러멜|카라멜|caramel/i], ["메이플", /메이플|maple/i], ["바닐라", /바닐라|vanilla/i],
  ["초콜릿", /초콜릿|초콜렛|쵸콜릿|chocolate|cocoa|카카오/i], ["견과", /견과|너트|넛|nutty|nut\b|hazelnut|almond|아몬드|헤이즐넛/i],
  ["홍차", /홍차|black\s*tea|얼그레이|earl\s*grey/i], ["허브", /허브|herb/i], ["스파이스", /스파이스|spice|시나몬\s*향|계피/i],
];

function pad(n) { return String(n).padStart(2, "0"); }
function validDate(y, m, d) {
  const dt = new Date(`${y}-${pad(m)}-${pad(d)}T00:00:00`);
  return !isNaN(dt) && dt.getMonth() + 1 === Number(m) ? `${y}-${pad(m)}-${pad(d)}` : null;
}

// 텍스트 속 날짜 후보 (위치 포함)
function findDates(text, today) {
  const out = [];
  const year = today.getFullYear();
  const re = /(\d{1,4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,4})\s*일?|(?<![\d.])(\d{1,2})\s*[.\/월]\s*(\d{1,2})\s*일?(?![\d.])/g;
  const yr = s => (s.length <= 2 ? 2000 + Number(s) : Number(s));
  let m;
  while ((m = re.exec(text))) {
    let iso = null;
    if (m[1]) {
      const [a, b, c] = [m[1], m[2], m[3]];
      // 년-월-일 (한국식) → 월/일/년 (미국식) → 일/월/년 순으로 시도
      if (a.length !== 3 && c.length <= 2) iso = validDate(yr(a), b, c);
      if (!iso && a.length <= 2 && c.length !== 3 && c.length !== 1) iso = validDate(yr(c), a, b) || validDate(yr(c), b, a);
    } else {
      iso = validDate(year, m[4], m[5]);
    }
    if (iso) out.push({ iso, index: m.index });
  }
  return out;
}

export function parseRoastDate(text, today = new Date()) {
  const dates = findDates(text, today);
  const todayIso = today.toISOString().slice(0, 10);
  const minIso = new Date(today.getTime() - 120 * 86400000).toISOString().slice(0, 10);
  const plausible = dates.filter(d => d.iso <= todayIso && d.iso >= minIso);
  if (!plausible.length) return null;
  // 로스팅 키워드 바로 뒤(80자 이내)의 날짜를 우선
  const kw = /로스팅|로스트|볶은|생산일|제조일|roast(ed|ing)?|packed|r\.?\s*d\.?/gi;
  let k;
  while ((k = kw.exec(text))) {
    const near = plausible.find(d => d.index >= k.index && d.index - k.index < 80);
    if (near) return near.iso;
  }
  // 없으면 가장 최근 날짜 (유통기한은 미래라 이미 제외됨)
  return plausible.map(d => d.iso).sort().at(-1);
}

function firstMatch(text, table) {
  for (const [v, re] of table) if (re.test(text)) return v;
  return null;
}

export function parseBeanText(raw, today = new Date()) {
  const text = (raw || "").replace(/[|_~`]/g, " ").replace(/[ \t]+/g, " ");
  const out = {};
  const origin = firstMatch(text, ORIGINS);
  const region = firstMatch(text, REGIONS);
  if (origin) out.origin = origin;
  if (origin || region) out.name = [origin, region].filter(Boolean).join(" ");
  const roast = firstMatch(text.replace(/다크\s*초콜[릿렛]|dark\s*choc\w*/gi, " "), ROASTS);
  if (roast) out.roast = roast;
  const process = firstMatch(text, PROCESSES);
  if (process) out.process = process;
  const roastDate = parseRoastDate(text, today);
  if (roastDate) out.roastDate = roastDate;
  const w = [...text.matchAll(/(\d{2,4})\s*(g|그램|gram)\b/gi)].map(m => Number(m[1])).filter(n => n >= 100 && n <= 2000);
  if (w.length) out.remaining_g = Math.max(...w);
  const notes = FLAVORS.filter(([, re]) => re.test(text)).map(([v]) => v);
  if (notes.length) out.notes = notes.slice(0, 6).join(", ");
  const roasterLine = text.split(/\n/).map(s => s.trim())
    .find(l => /(roasters?|roastery|coffee\s*(co|company|lab)|로스터스|로스터리|커피\s*(컴퍼니|랩))/i.test(l) && l.length <= 40);
  if (roasterLine) out.roaster = roasterLine;
  // 노트로 맛 프로파일 힌트 (사용자가 슬라이더로 덮어쓸 수 있음)
  const bright = notes.filter(n => ["레몬", "라임", "오렌지", "자몽", "시트러스", "베리", "블루베리", "라즈베리", "딸기", "체리", "자스민", "꽃향", "베르가못", "와인"].includes(n)).length;
  const sweet = notes.filter(n => ["꿀", "흑설탕", "캐러멜", "메이플", "바닐라", "복숭아", "살구", "열대과일", "초콜릿"].includes(n)).length;
  if (bright >= 2) out.acidity = 4;
  if (sweet >= 2) out.sweetness = 4;
  return out;
}

// 여러 장 결과 합치기: 먼저 찾은 값을 유지, 노트는 합집합
export function mergeParsed(list) {
  const out = {};
  const notes = new Set();
  for (const p of list) {
    for (const [k, v] of Object.entries(p)) {
      if (k === "notes") v.split(/,\s*/).forEach(n => n && notes.add(n));
      else if (out[k] == null) out[k] = v;
    }
  }
  if (notes.size) out.notes = [...notes].slice(0, 6).join(", ");
  return out;
}
