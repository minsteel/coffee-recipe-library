// 원두 봉투 사진의 글자(OCR 결과) → 원두 정보
// 인식이 불완전해도 찾은 것만 채운다.

// 각 표는 [한국어 표기, 한국어·영어·스페인어·포르투갈어·일본어 표현]. 찾으면 한국어로 기입된다.
const ORIGINS = [
  ["에티오피아", /에티오피아|ethiopia|etiop[ií]a|エチオピア/i], ["케냐", /케냐|kenya|ケニア/i],
  ["콜롬비아", /콜롬비아|colombia|コロンビア/i], ["브라질", /브라질|brazil|brasil|ブラジル/i],
  ["과테말라", /과테말라|guatemala|グアテマラ/i], ["코스타리카", /코스타리카|costa\s*rica|コスタリカ/i],
  ["파나마", /파나마|panam[aá]|パナマ/i], ["온두라스", /온두라스|honduras|ホンジュラス/i],
  ["엘살바도르", /엘\s*살바도르|el\s*salvador|エルサルバドル/i], ["니카라과", /니카라과|nicaragua|ニカラグア/i],
  ["페루", /페루|\bper[uú]\b|ペルー/i], ["볼리비아", /볼리비아|bolivia|ボリビア/i], ["에콰도르", /에콰도르|ecuador|エクアドル/i],
  ["멕시코", /멕시코|m[eé]xico|メキシコ/i], ["르완다", /르완다|rwanda|ルワンダ/i], ["부룬디", /부룬디|burundi|ブルンジ/i],
  ["탄자니아", /탄자니아|tanzania|タンザニア/i], ["우간다", /우간다|uganda|ウガンダ/i], ["예멘", /예멘|yemen|イエメン/i],
  ["인도네시아", /인도네시아|indonesia|インドネシア/i], ["인도", /(^|[^네])인도(?!네)|\bindia\b|インド(?!ネ)/i],
  ["베트남", /베트남|vietnam|ベトナム/i], ["중국", /중국|china|윈난|yunnan|雲南|中国/i],
  ["파푸아뉴기니", /파푸아|papua/i], ["미국 하와이", /하와이|hawaii|코나|\bkona\b|ハワイ/i], ["자메이카", /자메이카|jamaica|ジャマイカ/i],
  ["콩고", /콩고|congo/i], ["말라위", /말라위|malawi/i], ["잠비아", /잠비아|zambia/i], ["태국", /태국|thailand/i],
  ["미얀마", /미얀마|myanmar/i], ["라오스", /라오스|\blaos\b/i], ["필리핀", /필리핀|philippines/i], ["대만", /대만|taiwan/i],
];
const REGIONS = [
  // 에티오피아
  ["예가체프", /예가체프|예가체페|yirga\s*che(ff|f)e|イルガチェフェ/i], ["시다마", /시다마|시다모|sidam[ao]|シダモ/i],
  ["구지", /구지|\bguji\b|グジ/i], ["하라", /하라르|\bharrar?\b|ハラー/i], ["게뎁", /게뎁|gedeb/i], ["코체레", /코체레|kochere/i],
  ["워카", /워카|\bworka\b/i], ["첼베사", /첼베사|chelbesa/i], ["반코 고티티", /반코|banko/i], ["함벨라", /함벨라|hambela/i],
  ["샤키소", /샤키소|shakiso/i], ["벤사", /벤사|\bbensa\b/i], ["짐마", /짐마|jimma/i], ["리무", /리무|\blimu\b/i],
  ["아리차", /아리차|aricha/i], ["이디도", /이디도|idido/i], ["콩가", /콩가|\bkonga\b/i],
  // 케냐
  ["니에리", /니에리|nyeri/i], ["키리냐가", /키리냐가|kirinyaga/i], ["키암부", /키암부|kiambu/i], ["무랑가", /무랑가|murang'?a/i], ["엠부", /엠부|\bembu\b/i],
  // 중남미
  ["안티구아", /안티구아|antigua/i], ["아카테낭고", /아카테낭고|acatenango/i], ["아티틀란", /아티틀란|atitl[aá]n/i], ["우에우에테낭고", /우에우에|huehue/i],
  ["우일라", /우일라|huila/i], ["나리뇨", /나리뇨|nari[nñ]o/i], ["카우카", /카우카|cauca/i], ["톨리마", /톨리마|tolima/i], ["안티오키아", /안티오키아|antioquia/i],
  ["세하도", /세하도|cerrado/i], ["술 데 미나스", /술\s*데\s*미나스|sul\s*de\s*minas/i], ["모지아나", /모지아나|mogiana/i], ["산토스", /산토스|santos/i],
  ["타라주", /타라주|tarraz[uú]/i], ["웨스트 밸리", /웨스트\s*밸리|west\s*valley/i], ["센트럴 밸리", /센트럴\s*밸리|central\s*valley/i],
  ["보케테", /보케테|boquete/i], ["볼칸", /볼칸|volc[aá]n/i], ["마르칼라", /마르칼라|marcala/i], ["산타 바바라", /산타\s*바바라|santa\s*b[aá]rbara/i],
  ["카하마르카", /카하마르카|cajamarca/i], ["치아파스", /치아파스|chiapas/i], ["오악사카", /오악사카|oaxaca/i],
  // 아시아·기타
  ["만델링", /만델링|mandheling|マンデリン/i], ["아체", /아체|\baceh\b/i], ["가요", /아체\s*가요|\bgayo\b/i], ["토라자", /토라자|toraja|トラジャ/i],
  ["자바", /자바|\bjava\b/i], ["발리", /발리|\bbali\b/i], ["모카", /모카|mocha|モカ/i], ["블루마운틴", /블루\s*마운틴|blue\s*mountain|ブルーマウンテン/i],
];
const VARIETIES = [
  ["게이샤", /게이샤|g[ea]isha|gesha|ゲイシャ/i], ["핑크 부르봉", /핑크\s*부르봉|pink\s*bourbon/i], ["부르봉", /(?<!핑크\s*)부르봉|(?<!pink\s)bourbon|ブルボン/i],
  ["티피카", /티피카|typica|ティピカ/i], ["카투라", /카투라|caturra/i], ["카투아이", /카투아이|catua[ií]/i], ["파카마라", /파카마라|pacamara/i],
  ["SL28", /sl\s*-?28/i], ["SL34", /sl\s*-?34/i], ["에어룸", /에어룸|토착종|heirloom|landrace|74110|74158/i], ["시드라", /시드라|sidra/i],
  ["우시우시", /우시\s*우시|wush\s*wush/i], ["마라고지페", /마라고지페|maragogype/i], ["카스티요", /카스티요|castillo/i],
];
const ROASTS = [ // 긴 표현부터 검사
  [4, /미디엄\s*다크|medium[\s-]*dark|중강배전|풀\s*시티|full\s*city|tueste\s*medio[\s-]*oscuro|torra\s*m[eé]dia[\s-]*escura|中深煎り|フルシティ/i],
  [2, /미디엄\s*라이트|medium[\s-]*light|약중배전|하이\s*로스트|high\s*roast|tueste\s*medio[\s-]*claro|torra\s*m[eé]dia[\s-]*clara|中浅煎り|ハイロースト/i],
  [5, /다크|dark|강배전|프렌치|french|이탈리안|italian|tueste\s*oscuro|torra\s*escura|深煎り|フレンチ|イタリアン/i],
  [1, /라이트|\blight\b|약배전|시나몬\s*로스트|cinnamon\s*roast|노르딕|nordic|tueste\s*claro|torra\s*clara|浅煎り|シナモン/i],
  [3, /미디엄|medium|중배전|시티\s*로스트|city\s*roast|tueste\s*medio|torra\s*m[eé]dia|中煎り|シティ/i],
];
const PROCESSES = [
  ["other", /무산소|애너로빅|anaerobic|anaer[oó]bico|카보닉|carbonic|발효|ferment|인퓨즈|infused|嫌気性/i],
  ["honey", /허니(?!\s*(같은|향))|honey\s*process\w*|(yellow|red|black|white)\s*honey|miel\s*process|proceso\s*miel|펄프드\s*내추럴|pulped\s*natural|cereja\s*descascado|ハニー/i],
  ["natural", /내추럴|내츄럴|natural|건식|dry\s*process|seco|ナチュラル|非水洗/i],
  ["washed", /워시드|워시|washed|수세식|습식|wet\s*process|lavado|ウォッシュト|ウォッシュド|水洗/i],
];
const FLAVORS = [
  // 꽃·차
  ["자스민", /자스민|재스민|jasmine|jazm[ií]n|ジャスミン/i], ["장미", /장미|\brose\b|rosa|ローズ/i], ["라벤더", /라벤더|lavender/i],
  ["히비스커스", /히비스커스|hibiscus/i], ["꽃향", /꽃|플로럴|floral|flor(al)?es|フローラル/i], ["베르가못", /베르가못|bergamot/i],
  ["홍차", /홍차|black\s*tea|얼그레이|earl\s*grey|紅茶/i], ["녹차", /녹차|green\s*tea/i],
  // 시트러스
  ["레몬", /레몬|lemon|lim[oó]n|レモン/i], ["라임", /라임|\blime\b|ライム/i], ["오렌지", /오렌지|orange|naranja|オレンジ/i],
  ["자몽", /자몽|grapefruit|pomelo|toronja|グレープフルーツ/i], ["유자", /유자|yuzu/i], ["시트러스", /시트러스|citrus|c[ií]trico|シトラス/i],
  // 과일
  ["복숭아", /복숭아|peach|durazno|melocot[oó]n|ピーチ|桃/i], ["천도복숭아", /천도복숭아|nectarine/i], ["살구", /살구|apricot|albaricoque|アプリコット/i],
  ["자두", /자두|\bplums?\b|ciruela|プラム/i], ["청사과", /청사과|green\s*apple/i], ["사과", /(?<!청)사과|(?<!green\s)apple|manzana|アップル|りんご/i],
  ["배", /(^|\s)배(\s|,|$)|\bpear\b/i], ["적포도", /적포도|red\s*grape/i], ["청포도", /청포도|white\s*grape|green\s*grape|muscat|머스캣|マスカット/i],
  ["포도", /(?<![적청])포도|(?<!red\s|white\s|green\s)grape(?!fruit)|uva|グレープ(?!フ)/i], ["체리", /체리|cherr(y|ies)|cereza|チェリー/i],
  ["딸기", /딸기|strawberr(y|ies)|fresa|ストロベリー|いちご/i], ["블루베리", /블루베리|blueberr(y|ies)|ブルーベリー/i],
  ["라즈베리", /라즈베리|raspberr(y|ies)|frambuesa|ラズベリー/i], ["블랙커런트", /블랙\s*커런트|black\s*currant|cassis|카시스|カシス/i],
  ["크랜베리", /크랜베리|cranberr(y|ies)/i], ["베리", /(?<![블루라즈크랜])베리|(?<!blue|rasp|straw|cran)berr(y|ies)|frutos\s*rojos|ベリー/i],
  ["리치", /리치|lychee|litchi/i], ["망고", /망고|mango|マンゴー/i], ["파인애플", /파인애플|pineapple|pi[nñ]a|パイナップル/i],
  ["패션후르츠", /패션\s*후르츠|패션\s*프루트|passion\s*fruit|maracuy[aá]/i], ["열대과일", /열대|트로피컬|tropical|トロピカル/i],
  ["멜론", /멜론|melon|メロン/i], ["수박", /수박|watermelon/i], ["키위", /키위|kiwi/i], ["석류", /석류|pomegranate/i],
  ["무화과", /무화과|\bfigs?\b/i], ["건포도", /건포도|raisin/i], ["대추", /대추|dried\s*dates?|medjool/i], ["건과일", /건과일|dried\s*fruit/i],
  ["핵과일", /핵과일|stone\s*fruit/i], ["붉은 과일", /붉은\s*과일|red\s*fruit/i], ["와인", /와인|wine|winey|vino|ワイン/i],
  // 단맛
  ["꿀", /꿀|honey\s*(sweet|like)?(?!\s*process)|miel\s*de|ハチミツ|蜂蜜/i], ["흑설탕", /흑설탕|brown\s*sugar|panela|az[uú]car\s*morena|黒糖/i],
  ["사탕수수", /사탕수수|sugar\s*cane|ca[nñ]a/i], ["당밀", /당밀|molasses/i], ["캐러멜", /캐러멜|카라멜|caramel|ャラメル/i],
  ["토피", /토피|toffee/i], ["버터스카치", /버터스카치|butterscotch/i], ["메이플", /메이플|maple/i], ["바닐라", /바닐라|vanilla|vainilla|バニラ/i],
  // 초콜릿·견과
  ["다크초콜릿", /다크\s*초콜[릿렛]|dark\s*choc\w*/i], ["밀크초콜릿", /밀크\s*초콜[릿렛]|milk\s*choc\w*/i],
  ["초콜릿", /(?<![다크밀크]\s*)초콜릿|초콜렛|쵸콜릿|(?<!dark\s|milk\s)chocolate|cocoa|cacao|카카오|チョコレート/i],
  ["호두", /호두|walnut/i], ["아몬드", /아몬드|almond|almendra|アーモンド/i], ["헤이즐넛", /헤이즐넛|hazelnut|ヘーゼルナッツ/i],
  ["땅콩", /땅콩|peanut/i], ["견과", /견과|너트|nutty|\bnuts?\b|nueces|ナッツ/i],
  // 기타
  ["허브", /허브|herb(al)?/i], ["시나몬", /시나몬\s*향|계피|cinnamon\s*(spice|note)?(?=,|\s|$)/i], ["정향", /정향|clove/i],
  ["스파이스", /스파이스|spic(e|y)|especia|スパイス/i], ["요거트", /요거트|yogh?urt/i], ["럼", /(^|[\s,])럼($|[\s,])|\brum\b/i],
  ["위스키", /위스키|whisk(e)?y/i], ["스모키", /스모키|smoky|smoke/i], ["흙내음", /흙내음|earthy/i], ["삼나무", /삼나무|cedar/i], ["콜라", /콜라|\bcola\b/i],
];

const NOTE_FAMILY = {
  "베리": ["블루베리", "라즈베리", "딸기", "블랙커런트", "크랜베리"],
  "초콜릿": ["다크초콜릿", "밀크초콜릿"],
  "포도": ["적포도", "청포도"],
  "사과": ["청사과"],
  "견과": ["호두", "아몬드", "헤이즐넛", "땅콩"],
  "시트러스": ["레몬", "라임", "오렌지", "자몽", "유자"],
  "열대과일": ["망고", "파인애플", "패션후르츠", "리치"],
  "꽃향": ["자스민", "장미", "라벤더", "히비스커스"],
};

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

// ---------- 블렌드 판별 ----------
const BLEND_WORD = /블렌드|블랜드|blend|mezcla|blend[ae]|ブレンド|배합|하우스\s*커피|house\s*coffee/i;
const BLEND_NAMES = [
  [/house\s*blend/i, "하우스 블렌드"], [/espresso\s*blend/i, "에스프레소 블렌드"], [/signature\s*blend/i, "시그니처 블렌드"],
  [/seasonal\s*blend/i, "시즌 블렌드"], [/breakfast\s*blend/i, "브렉퍼스트 블렌드"], [/decaf\s*blend/i, "디카페인 블렌드"],
  [/dark\s*blend/i, "다크 블렌드"], [/morning\s*blend/i, "모닝 블렌드"], [/ブレンド/, "블렌드"], [/mezcla/i, "블렌드"],
];

// 국가별 등장 위치와 근처의 % (예: "브라질 60%", "40% Ethiopia")
function findComponents(text) {
  const comps = [];
  // "60% 브라질" (비율이 앞) / "브라질 60%" (비율이 뒤) 중 어느 형식인지: 첫 %가 첫 국가보다 앞이면 '앞' 형식
  const firstPct = text.search(/\d{1,3}\s*%/);
  const firstOrigin = Math.min(...ORIGINS.map(([, re]) => text.search(re)).filter(i => i >= 0), Infinity);
  const pctFirst = firstPct >= 0 && firstPct < firstOrigin;
  for (const [ko, re] of ORIGINS) {
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    const m = g.exec(text);
    if (!m) continue;
    const around = text.slice(Math.max(0, m.index - 8), m.index + m[0].length + 14);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 14).match(/^[^\n\d%]{0,8}?(\d{1,3})\s*%/);
    const before = text.slice(Math.max(0, m.index - 8), m.index).match(/(\d{1,3})\s*%[^\n\d%]{0,3}$/);
    const pct = Number(((pctFirst ? before : after) || [])[1]) || null;
    comps.push({ origin: ko, pct: pct && pct <= 100 ? pct : null, index: m.index, around });
  }
  return comps.sort((a, b) => (b.pct || 0) - (a.pct || 0) || a.index - b.index);
}

export function detectBlend(text) {
  const comps = findComponents(text);
  const hasWord = BLEND_WORD.test(text);
  const hasPct = comps.filter(c => c.pct).length >= 2;
  if (!hasWord && comps.length < 2) return null;
  if (!hasWord && !hasPct && comps.length < 3) {
    // 국가 2개만 보이고 블렌드 표시도 비율도 없으면 싱글(예: 원산지+수입국 표기)로 본다
    return null;
  }
  let name = null;
  for (const [re, ko] of BLEND_NAMES) if (re.test(text)) { name = ko; break; }
  if (!name) {
    const line = text.split(/\n/).map(l => l.trim()).find(l => BLEND_WORD.test(l) && l.length <= 30);
    if (line) name = line.replace(/\bblend\b/i, "블렌드").replace(/블랜드/, "블렌드");
    if (name && /^(블렌드|blend|mezcla|ブレンド)$/i.test(name.trim())) name = null;
  }
  if (!name) name = `블렌드 (${comps.slice(0, 3).map(c => c.origin).join("·")})`;
  return { name, components: comps.map(({ origin, pct }) => ({ origin, pct })) };
}

function firstMatch(text, table) {
  for (const [v, re] of table) if (re.test(text)) return v;
  return null;
}

export function parseBeanText(raw, today = new Date()) {
  const text = (raw || "").replace(/[|_~`]/g, " ").replace(/[ \t]+/g, " ");
  const out = {};
  const blend = detectBlend(text);
  if (blend) {
    out.type = "blend";
    out.name = blend.name;
    if (blend.components.length) out.origin = blend.components.map(c => c.pct ? `${c.origin} ${c.pct}%` : c.origin).join(", ");
  } else {
    const origin = firstMatch(text, ORIGINS);
    const region = firstMatch(text, REGIONS);
    const variety = firstMatch(text, VARIETIES);
    if (origin) out.origin = origin;
    if (variety) out.variety = variety;
    if (origin || region || variety) out.name = [origin, region, variety].filter(Boolean).join(" ");
    if (origin) out.type = "single";
  }
  const roast = firstMatch(text.replace(/다크\s*(초콜[릿렛]|체리|베리|과일)|dark\s*(choc|cherr|berr|fruit|rum)\w*|(light|medium|full|heavy)[\s-]*(body|bodied)|(라이트|미디엄|풀)\s*바디|cinnamon\s*(spice|note)/gi, " "), ROASTS);
  if (roast) out.roast = roast;
  // '가공/Process' 줄이 있으면 그 줄을 우선 (컵노트의 Honey를 허니 가공으로 오인하지 않게)
  const procLine = text.split(/\n/).find(l => /가공|프로세스|process|proceso|processing|精製/i.test(l)) || "";
  const process = firstMatch(procLine, PROCESSES) || (/honey|miel/i.test(procLine) ? "honey" : null) || firstMatch(text, PROCESSES);
  if (process) out.process = process;
  const roastDate = parseRoastDate(text, today);
  if (roastDate) out.roastDate = roastDate;
  const w = [...text.matchAll(/(\d{2,4})\s*(g|그램|gram)\b/gi)].map(m => Number(m[1])).filter(n => n >= 100 && n <= 2000);
  if (w.length) out.remaining_g = Math.max(...w);
  let notes = FLAVORS.filter(([, re]) => re.test(text)).map(([v]) => v);
  // 구체적인 노트가 있으면 같은 계열의 포괄 노트는 뺀다 (예: 블루베리 → '베리' 생략)
  for (const [general, specifics] of Object.entries(NOTE_FAMILY)) {
    if (notes.includes(general) && specifics.some(n => notes.includes(n))) notes = notes.filter(n => n !== general);
  }
  if (notes.length) out.notes = notes.slice(0, 6).join(", ");
  const roasterLine = text.split(/\n/).map(s => s.trim())
    .find(l => /(roasters?|roastery|coffee\s*(co|company|lab)|로스터스|로스터리|커피\s*(컴퍼니|랩))/i.test(l) && l.length <= 40);
  if (roasterLine) out.roaster = roasterLine;
  // 노트로 맛 프로파일 힌트 (사용자가 슬라이더로 덮어쓸 수 있음)
  const bright = notes.filter(n => ["레몬", "라임", "오렌지", "자몽", "유자", "시트러스", "베리", "블루베리", "라즈베리", "블랙커런트", "크랜베리", "딸기", "체리", "자스민", "꽃향", "베르가못", "히비스커스", "청사과", "적포도", "청포도", "와인"].includes(n)).length;
  const sweet = notes.filter(n => ["꿀", "흑설탕", "사탕수수", "당밀", "캐러멜", "토피", "버터스카치", "메이플", "바닐라", "복숭아", "천도복숭아", "살구", "망고", "열대과일", "초콜릿", "밀크초콜릿", "다크초콜릿"].includes(n)).length;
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
  const blend = list.find(p => p.type === "blend");
  if (blend) { out.type = "blend"; out.name = blend.name; if (blend.origin) out.origin = blend.origin; delete out.variety; }
  return out;
}

// 직접 입력한 향미 노트·원산지도 한국어로 맞춤 (모르는 단어는 그대로 둠)
export function translateNotes(str) {
  if (!str) return str;
  const seen = new Set();
  return str.split(/[,/·、]+/).map(t => t.trim()).filter(Boolean).map(tok => {
    const hit = FLAVORS.find(([, re]) => re.test(tok));
    return hit ? hit[0] : tok;
  }).filter(n => !seen.has(n) && seen.add(n)).join(", ");
}
export function translateOrigin(str) {
  if (!str) return str;
  // 블렌드: "Brazil 60%, Ethiopia 40%" → "브라질 60%, 에티오피아 40%"
  return str.split(/\s*[,/+&·]\s*/).filter(Boolean).map(tok => {
    const hit = ORIGINS.find(([, re]) => re.test(tok));
    if (!hit) return tok;
    const pct = tok.match(/(\d{1,3})\s*%/);
    return pct ? `${hit[0]} ${pct[1]}%` : hit[0];
  }).join(", ");
}
