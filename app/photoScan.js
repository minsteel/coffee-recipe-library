// 원두 봉투 사진 → 원두 정보
// 기본: 폰 안에서 글자 인식(Tesseract, 무료). 설정에 Claude API 키가 있으면 AI 인식을 먼저 쓰고 실패 시 기본으로.
import { parseBeanText } from "./beanParse.js";

const TESSERACT_URL = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
export const AI_MODEL = "claude-haiku-5-5";

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("사진을 열 수 없어요")); };
    img.src = url;
  });
}

export async function resize(file, max = 1600) {
  const img = await loadImage(file);
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * scale);
  c.height = Math.round(img.naturalHeight * scale);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c;
}

// 흑백 + 대비 늘리기 (글자 인식률 향상)
function preprocess(src) {
  const c = document.createElement("canvas");
  c.width = src.width; c.height = src.height;
  const ctx = c.getContext("2d");
  ctx.drawImage(src, 0, 0);
  const im = ctx.getImageData(0, 0, c.width, c.height);
  const d = im.data;
  let lo = 255, hi = 0;
  const g = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    if (g[j] < lo) lo = g[j];
    if (g[j] > hi) hi = g[j];
  }
  const range = Math.max(1, hi - lo);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = ((g[j] - lo) * 255) / range;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(im, 0, 0);
  return c;
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve();
    const s = document.createElement("script");
    s.src = src; s.onload = resolve;
    s.onerror = () => reject(new Error("글자 인식 도구를 받지 못했어요. 인터넷 연결을 확인해주세요."));
    document.head.appendChild(s);
  });
}

export async function ocrScan(files, onProgress = () => {}) {
  onProgress("글자 인식 도구 준비 중… (처음 한 번은 10~20초)");
  await loadScript(TESSERACT_URL);
  const worker = await window.Tesseract.createWorker(["kor", "eng"], 1, {
    logger: m => { if (m.status === "recognizing text") onProgress(`글자 읽는 중… ${Math.round(m.progress * 100)}%`); },
  });
  const texts = [];
  try {
    for (let i = 0; i < files.length; i++) {
      onProgress(`사진 ${i + 1}/${files.length} 읽는 중…`);
      const canvas = preprocess(await resize(files[i], 1800));
      const { data } = await worker.recognize(canvas);
      texts.push(data.text);
    }
  } finally {
    await worker.terminate();
  }
  // 여러 장의 글자를 합쳐서 한 번에 해석 (앞면의 블렌드 이름 + 뒷면의 구성비 등)
  const fields = parseBeanText(texts.join("\n"));
  return { fields, method: "ocr", rawText: texts.join("\n---\n") };
}

const AI_PROMPT = today => `이 사진들은 같은 원두 봉투(앞·뒤·라벨)입니다. 사진에 실제로 보이는 정보만 읽어서 JSON 하나로만 답하세요. 설명 문장은 쓰지 마세요.
오늘 날짜: ${today}
{
 "type": "single(한 나라·한 농장/지역) | blend(여러 원산지를 섞음) 중 하나. 블렌드 표기, 여러 국가, 구성비(%)가 보이면 blend",
 "name": "원두 이름. 싱글은 '국가 지역 (농장/품종)' 예: 에티오피아 예가체프 코체레. 블렌드는 라벨에 적힌 블렌드 이름 예: 하우스 블렌드",
 "origin": "싱글은 생산 국가. 블렌드는 구성 국가와 비율 예: 브라질 60%, 에티오피아 40% (비율이 없으면 국가만)",
 "roaster": "로스터리 이름",
 "process": "washed | natural | honey | other 중 하나",
 "roast": "배전도 1(라이트)~5(다크) 숫자",
 "roastDate": "로스팅 날짜 YYYY-MM-DD (유통기한·포장일 말고 로스팅일. 연도가 없으면 오늘 기준 가장 가까운 과거)",
 "remaining_g": "용량 g 숫자",
 "notes": "컵노트를 한국어로 쉼표 구분",
 "acidity": "산미 1~5 (컵노트·가공·배전도로 판단, 모르면 null)",
 "sweetness": "단맛 1~5 또는 null",
 "body": "바디 1~5 또는 null"
}
사진에서 찾을 수 없는 항목은 null.
언어 규칙: 라벨이 영어·스페인어·일본어 등 어떤 언어든 값은 모두 한국어로 번역해서 쓰세요.
- 국가·지역·농장·품종은 한국에서 통용되는 한글 표기 (예: Yirgacheffe → 예가체프, Pink Bourbon → 핑크 부르봉)
- 컵노트는 한국어 일반 표현 (예: Black Currant → 블랙커런트, Stone fruit → 핵과일)
- 로스터 이름만 원래 표기를 유지`;

export async function aiScan(files, apiKey, onProgress = () => {}) {
  onProgress("AI가 사진을 읽는 중…");
  const images = [];
  for (const f of files) {
    const c = await resize(f, 1200);
    images.push(c.toDataURL("image/jpeg", 0.85).split(",")[1]);
  }
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: AI_MODEL,
      max_tokens: 800,
      messages: [{
        role: "user",
        content: [
          ...images.map(data => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } })),
          { type: "text", text: AI_PROMPT(new Date().toISOString().slice(0, 10)) },
        ],
      }],
    }),
  });
  if (!res.ok) {
    const msg = res.status === 401 ? "API 키가 올바르지 않아요" : `AI 인식 실패 (${res.status})`;
    throw new Error(msg);
  }
  const data = await res.json();
  const text = data.content?.map(c => c.text || "").join("") || "";
  const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  return { fields: cleanAi(json), method: "ai", rawText: text };
}

function cleanAi(j) {
  const out = {};
  const str = v => (typeof v === "string" && v.trim() && v.trim().toLowerCase() !== "null" ? v.trim() : null);
  const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? Math.round(n) : null; };
  if (j.type === "single" || j.type === "blend") out.type = j.type;
  if (str(j.name)) out.name = str(j.name);
  if (str(j.origin)) out.origin = str(j.origin);
  if (str(j.roaster)) out.roaster = str(j.roaster);
  if (["washed", "natural", "honey", "other"].includes(j.process)) out.process = j.process;
  if (num(j.roast, 1, 5)) out.roast = num(j.roast, 1, 5);
  if (/^\d{4}-\d{2}-\d{2}$/.test(j.roastDate || "")) out.roastDate = j.roastDate;
  if (num(j.remaining_g, 50, 5000)) out.remaining_g = num(j.remaining_g, 50, 5000);
  if (str(j.notes)) out.notes = str(j.notes);
  for (const k of ["acidity", "sweetness", "body"]) if (num(j[k], 1, 5)) out[k] = num(j[k], 1, 5);
  return out;
}

export async function scanBean(files, settings, onProgress) {
  if (settings.aiKey) {
    try { return await aiScan(files, settings.aiKey, onProgress); }
    catch (e) { onProgress(`${e.message} → 기본 글자 인식으로 다시 시도해요`); }
  }
  return ocrScan(files, onProgress);
}

// ---------- 인터넷에서 세부 정보 찾기 (Claude API + 웹 검색) ----------
export const LOOKUP_MODEL = "claude-haiku-5-5";
const LOOKUP_PROMPT = (roaster, name) => `원두 정보를 인터넷에서 찾아주세요.
로스터리: ${roaster || "(모름)"}
원두 이름: ${name}

1) 로스터리 공식 상품 페이지나 판매 페이지(스마트스토어 등)를 먼저 찾고, 없으면 신뢰할 만한 리뷰·쇼핑몰을 참고하세요.
2) 같은 로스터리의 같은 원두인지 확인하세요. 확신이 없으면 해당 항목은 null.
3) 아래 JSON 하나로만 답하세요. 모든 값은 한국어 (국가·지역·품종은 한국에서 쓰는 한글 표기).
{
 "matched": "찾은 상품명 (로스터리 포함)",
 "type": "single | blend",
 "roast": "배전도 1(라이트)~5(다크) 숫자. 로스터 표기(약배전/라이트 등)를 기준",
 "origin": "싱글: 국가 (지역·농장 포함 가능) / 블렌드: '브라질 60%, 에티오피아 40%' 형식",
 "process": "washed | natural | honey | other",
 "notes": "컵노트, 쉼표 구분",
 "acidity": "산미 1~5 또는 null (로스터 표기가 있으면 그 값)",
 "sweetness": "단맛 1~5 또는 null",
 "body": "바디 1~5 또는 null"
}`;

export async function webLookup(roaster, name, apiKey, onProgress = () => {}) {
  onProgress("인터넷에서 원두 정보를 찾는 중… (10~30초)");
  const messages = [{ role: "user", content: LOOKUP_PROMPT(roaster, name) }];
  const tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 4,
    user_location: { type: "approximate", country: "KR", timezone: "Asia/Seoul" } }];
  const content = [];
  // 검색이 길어지면 API가 pause_turn으로 끊어 보내므로 이어서 요청 (최대 3번)
  for (let i = 0; i < 3; i++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({ model: LOOKUP_MODEL, max_tokens: 1500, messages, tools }),
    });
    if (!res.ok) throw new Error(res.status === 401 ? "API 키가 올바르지 않아요" : `검색 실패 (${res.status})`);
    const data = await res.json();
    content.push(...(data.content || []));
    if (data.stop_reason !== "pause_turn") break;
    onProgress("검색 결과를 더 살펴보는 중…");
    messages.push({ role: "assistant", content: data.content });
  }
  const text = content.filter(c => c.type === "text").map(c => c.text).join("");
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end < start) return { fields: {}, sources: [], matched: "" };
  const json = JSON.parse(text.slice(start, end + 1));
  // 출처: 답에 인용된 페이지 우선, 없으면 검색 결과 상위
  const cited = content.flatMap(c => c.citations || []).map(c => ({ url: c.url, title: c.title }));
  const searched = content.filter(c => c.type === "web_search_tool_result" && Array.isArray(c.content))
    .flatMap(c => c.content).map(r => ({ url: r.url, title: r.title }));
  const seen = new Set();
  const sources = [...cited, ...searched].filter(s => s.url && !seen.has(s.url) && seen.add(s.url));
  return { fields: cleanAi(json), sources, matched: typeof json.matched === "string" ? json.matched : "" };
}
