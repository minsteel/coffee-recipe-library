# coffee-recipe-library

데일리 커피 드립 레시피 추천 앱(개인용 iOS)이 받아쓰는 푸어링 레시피 라이브러리.

## 앱 (PWA)
- `app/` — 아이폰 사파리에서 열고 공유 → "홈 화면에 추가"로 설치
- 원두·기록·학습값은 폰(localStorage)에만 저장, 설정 → 내보내기로 백업
- 레시피는 실행할 때마다 `library.json`을 새로 받음 (오프라인이면 마지막 버전)
- 로직 테스트: `node tests/engine.test.mjs`

## 구조
```
equipment.json          보유 장비 (A27, 칼리타 101, 매버릭 2.0)
roasters.json           자주 사는 로스터 (로스터 레시피 우선 수집·추천)
recipes/seed/           초기 레시피 5종 (F1~F5)
recipes/candidates/     주간 수집으로 들어온 후보
recipes/active/         평가로 검증된 레시피
recipes/retired/        평가가 낮아 제외된 레시피
library.json            앱이 받아가는 통합 파일 (스크립트로 생성)
scripts/build_library.py  검증 + library.json 생성
COLLECTING.md           수집·변환 규칙
logs/                   주간 수집 기록
```

## 레시피 패밀리
| id | 이름 | 드리퍼 | 특징 |
|---|---|---|---|
| F1-46-method | 4:6 방식 | A27 ◎ / 칼리타 ○ | 산미↔단맛·농도 정밀 조절 |
| F2-balanced-4pour | 밸런스 4푸어 | A27 ◎ / 칼리타 ○ | 기본, 5분 모드 |
| F3-clean-2pour | 클린 2푸어 | A27 전용 | 깔끔·밝은 산미 |
| F4-kalita-3hole | 칼리타 101 3구 | 칼리타 전용 | 단맛·바디 |
| F5-flash-iced | 급랭식 아이스 | A27 ◎ / 칼리타 ○ | 아이스, 산미↔단맛 조절 |

## 조절 값 규칙
- `tasteDirection`: −2(산미) … 0(균형) … +2(단맛)
- `strength`: light / normal / strong
- 분쇄는 µm 기준(A27). 드리퍼별 `grindClicksDelta`로 보정, 앱이 매버릭 클릭으로 환산

## 갱신
```
python3 scripts/build_library.py
```
