# 레시피 수집 기록 — 2026-12-05 (주간 자동 수집)

> 이번 실행 환경 제약: 유튜브(youtube.com)와 일부 로스터 사이트(momos.co.kr, unspecialty.com 게시판, community.unspecialty.com)는 자동 수집에서 열리지 않았다. 영상 제목은 검색 결과로만 확인했고 설명란·고정 댓글·자막은 읽지 못했다. 이전 `logs/collection-*.md`가 없어 이번 로그가 첫 기록이다.

## 1. 로스터 레시피

| 로스터 | 결과 | 비고 |
|---|---|---|
| UFO 커피 | **추가 1** (`ufo-origami-2pour`) | 공식 브루가이드 드리퍼별 페이지 8개 전부 확인 |
| 프릳츠 | 없음 | 공식몰 드립백 페이지는 "물을 세 번에 나눠 부으세요"만 있음(물량·온도 없음). 상품 Q&A 게시판은 robots 차단. 공식 몰을 `channels`에 추가 |
| 모모스 | 없음 (접속 실패) | 공식몰 '추출 가이드' 게시판에 「프루티봉봉 블렌드 브루잉 레시피」 글이 있으나 사이트가 자동 접근 거부. Q&A에도 레시피 문의 다수(하리오·아이스 2인분 등). 해당 게시판 URL을 `channels`에 추가 — 다음 주 재시도 또는 수동 확인 필요 |
| Porti | 없음 | 검색 결과에 공식 채널·레시피 없음 |
| 비로소 | 없음 | 검색 결과에 공식 채널·레시피 없음 |
| 클라리멘토 | 변화 없음 | 기존 `clarimento-v60-hot`의 푸어 배분(pours_estimated) 원문 확인 시도 — 영상 접근 불가로 미확인 |

### UFO 커피 브루가이드 페이지 (https://ufocoffee.co.kr/brewguide)
- Clever Dripper — https://ufocoffee.co.kr/brewguide/detail/64b66487011c1ff2a5d81bdc — 침지식(20g/300g, 92~93°C, 1:30 침지). 보유 장비로 불가 → 미채택
- Dripbag — .../64b665bb011c1ff2a5d82ac7 — 수치 없음 → 미채택
- Aeropress — .../64b66675011c1ff2a5d83176 — 장비 없음 → 미채택
- Balmuda Coffee Maker — .../64b66809011c1ff2a5d841af — 머신 → 미채택
- Espresso — .../64b668c0011c1ff2a5d8495e — 미채택
- Hario V60 — .../64b6695f011c1ff2a5d84f8d — 기존 `ufo-v60-house`와 동일, 변경 없음
- **Origami Dripper** — https://ufocoffee.co.kr/brewguide/detail/64b669f1011c1ff2a5d8553c — **채택** → `ufo-origami-2pour`
  - 원문: 20g, 웨이브 필터, 92~93°C, 0:00 뜸 40g → 1:00 +120g → 2:10 +120g(총 280g, 1:14) → 2:50 끝
  - 15g 환산: 30 → 120 → 210g, 92°C, 목표 2:50
  - 분쇄: 원문 표기 없음 → **추정** (F2 밸런스 4푸어 µm, 코만단테 23/24/25/27/28클릭, 배전도 1~5)
- Moka Pot — .../64b66af0011c1ff2a5d85dee — 미채택

## 2. 모아서 소개하는 곳 (aggregators)

### 언스페셜티 / 안스타 유튜브 — 영상 본문 접근 불가, 제목만 확인
| 영상 | URL | 결과 |
|---|---|---|
| 12월 월픽, 센터커피의 커피 가이드 [레시피 통합본] | https://www.youtube.com/watch?v=tP0cw6mrlUU | 설명란 미확인 (로스터 목록 외, 일반 레시피 후보) |
| 12월 월픽, 센터커피의 커피 가이드 [레시피 통합본] | https://www.youtube.com/watch?v=cRwHlXo_gzk | 위와 같은 제목(다른 해 추정), 미확인 |
| 고로커피 로스터스의 커피를 집에서 맛있게 먹는 방법 [레시피 통합본] | https://www.youtube.com/watch?v=HwlULT-mN18 | 접속 실패 |
| 먼스커피의 커피를 집에서 맛있게 먹는 방법 [레시피 통합본] | https://www.youtube.com/watch?v=gL11fNPBR2I | 접속 실패 |
| 해월의 커피를 집에서 맛있게 먹는 방법 [레시피 통합본] | https://www.youtube.com/watch?v=jFGzolF_zhE | 미확인 |
| 토치커피의 커피를 집에서 맛있게 먹는 방법 [레시피 통합본] | https://www.youtube.com/watch?v=OzwyleZZXnc | 미확인 |
| 블랙업커피의 커피를 집에서 맛있게 먹는 방법 [레시피 통합본] | https://www.youtube.com/watch?v=zPC3Duiz9VY | 미확인 |
| 안밀의 커피를 집에서 맛있게 먹는 방법 [레시피 통합본] | https://www.youtube.com/watch?v=XVxCNV7i-tQ | 미확인 |
| 아얀투의 커피를 집에서 맛있게 먹는 방법 [레시피 통합본] | https://www.youtube.com/watch?v=3oKVduyK93s | 미확인 |
| 4월 월픽, 딥블루레이크의 커피 가이드 [레시피 통합본] | https://www.youtube.com/watch?v=QrFYMtP0cRo | 미확인 |

- [브루잉 레시피] 재생목록(43개): 영상 목록이 자바스크립트로만 로드되어 읽지 못함
- community.unspecialty.com/recipe/list: 자바스크립트 앱이라 내용 없음
- unspecialty.com 월피커 게시판 '모모스커피 - 프루티봉봉' (https://unspecialty.com/article/%EC%9B%94%ED%94%BC%EC%BB%A4-%EA%B2%8C%EC%8B%9C%ED%8C%90/5/34629/): 에스프레소 후기(21g, 24~26초)뿐, 핸드드립 수치 없음 → 미채택
- 위 영상 중 로스터 목록(roasters.json)에 있는 곳은 없음. 다음 실행에서 영상 설명란을 읽을 수 있으면 다시 확인

### 코케 홈카페 (koke.kr)
- 검색 결과에 원두 상세 페이지가 잡히지 않았고 사이트 직접 접속도 차단 → 결과 없음

## 3. 일반 레시피

### 추가
- **`hoffmann-1cup-v60` — 호프만 1컵 V60 (5푸어)** · 코만단테 **20클릭** (원문 표기, 600µm)
  - 출처: https://www.youtube.com/watch?v=1oB1oDrDkHM (James Hoffmann), 클릭 표기 https://kb.chrisltd.com/coffee/other-recipes, 타이밍 https://aeroprecipe.com/recipes/james-hoffmann-better-1-cup-v60-technique
  - 15g/250g, 뜸 50g → 0:45/1:10/1:30/1:50에 50g씩, 스월, 3:00 내외
  - 원문 100°C → 앱 상한 96°C로 낮춤(notes에 기록). 배전도 1~3. A27 best, 칼리타 ok

### 미채택
- Nas Jaafar WBrC 2026 UFO 드리퍼 레시피 (https://gota.cafe/en/recipes/ufo/ufo-jaafar-wbrc) — 하리오 스위치 침지 단계가 핵심이라 A27로 재현 불가, 클릭 표기도 없음
- 용챔 진한 아이스 핸드드립 20g (https://www.recipio.kr/recipes/lJxGYZeA, 원본 https://www.youtube.com/watch?v=xX1FA83_h2Q) — 코만단테 24클릭 표기는 있으나 얼음량이 '적당량'으로 없음, 클릭(24≈720µm)과 µm(950~1050) 표기가 서로 안 맞음
- Basic Barista 아이스 플래시 브루 (https://thebasicbarista.com/en-us/blogs/recipes/how-to-make-the-best-iced-coffee-flash-brew-recipe) — 코만단테 15~20클릭이지만 스위치 침지(밸브 닫고 2:30) 방식
- Basic Barista V60 (https://thebasicbarista.com/en-us/blogs/article/how-to-brew-v60) — 클릭 20~30 범위, 푸어 시간 없음
- Hario V60 01 Japanese Iced (https://gota.cafe/en/recipes/v60-01/v60-01-iced) — 분쇄 'fine' 말로만
- Takumi Kalita Wave (https://www.takumibrew.com/brew-guides/kalita-wave-brew-guide/), Kurasu Kalita 102 (https://gota.cafe/en/recipes/kalita-102/kalita-102-light), Lance Hedrick V60 (https://lamose.com/blogs/recipes/lance-hedricks-pour-over-masterclass-v60-technique), Podium 플래시 브루 (https://podiumcoffeeclub.com/blogs/blog/japanese-iced-pour-over-flash-brew), Basic Barista 아이스 푸어오버 — 모두 분쇄가 말로만 있거나 클릭 없음
- Thoughtful Coffee NYC 레시피 2종 — 푸어 시간 없음, OXO/EK43 기준

## 4. 기타 변경
- `roasters.json`: 모모스 공식 추출 가이드 게시판, 프릳츠 공식 몰을 `channels`에 추가
