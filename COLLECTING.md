# 레시피 수집 규칙

주간 자동 수집 작업과 사람이 레시피를 추가할 때 모두 이 규칙을 따른다.

## 어디서 찾나
- 유튜브: 핸드드립, pour over, 4:6 method, flash brew / japanese iced coffee, Kalita 101 관련 영상의 제목·설명란·공개 자막
- 웹: 바리스타·로스터 브루 가이드, World Brewers Cup 레시피, 커피 매체
- 영상 화면에만 나오는 수치는 가져올 수 없으므로 텍스트에 수치가 있는 것만 채택

## 채택 기준
- 원두량, 물량, 온도, 푸어 시간·물량이 모두 확인될 것
- 분쇄 기준은 **코만단테 C40 클릭**을 우선으로 찾는다 (공유 레시피 대부분이 코만단테 기준). 검색어에 "Comandante clicks" 등을 함께 넣을 것
  - 코만단테 클릭 → `grind_ref: {"grinder": "Comandante C40", "um_per_click": 30, "clicks_by_roast": {...}}` 로 원문 그대로 기록. `grind_um_by_roast`는 비워두면 빌드 스크립트가 클릭×30µm로 채움
  - 다른 그라인더 기준이면 µm로 환산할 근거(제조사 표·µm 표기)가 있을 때만 채택하고, 코만단테 클릭으로도 환산해 `grind_ref`에 넣는다. 환산 근거는 `notes`에
  - 분쇄가 "medium-fine"처럼 말로만 적힌 레시피는 채택하지 않는다
- 장비 호환: 원뿔형 드리퍼 레시피 → `A27`, 평바닥 3구·부채꼴 레시피 → `Kalita101`
- 기존 레시피와 비율·푸어 구조·온도가 거의 같으면 새로 만들지 않고 기존 파일의 `sources`에 출처만 추가

## 변환
- 1인분으로 축소: 핫 원두 15g, 아이스(급랭식) 원두 18g. 비율과 푸어 비중은 유지
- 물 + 얼음 ≤ 350g (A27 세트 서버 권장량)
- 콜드브루는 수집하지 않음
- 분쇄는 코만단테 클릭(`grind_ref`)과 µm(`grind_um_by_roast`)를 함께 둔다. 앱은 µm를 사용자가 고른 그라인더 단위로 환산하고, 코만단테 클릭도 참고로 함께 보여준다

## 파일
- 새 레시피는 `recipes/candidates/<id>.json`, `status: "candidate"`
- `id`는 파일명과 같게, 영문 소문자·숫자·하이픈
- 형식은 `recipes/seed/` 파일과 동일. `levers`에 산미↔단맛(`tasteDirection`, −2 산미 ~ +2 단맛)과 농도(`strength`: light/normal/strong) 조절 방법을 반드시 채움
- 추가 후 `python3 scripts/build_library.py`가 통과해야 커밋
- 수집 결과는 `logs/collection-YYYY-MM-DD.md`에 출처 URL과 함께 요약

## 상태 전환 (앱 평가 결과 기반)
- candidate → active: 평가 3회 이상, 평균 3.5 이상
- active → retired: 평가 5회 이상, 평균 2.5 미만
