# Sigma Desk

**초등 사칙연산의 법칙에서 대학 선형대수·미분방정식까지, 150개의 수학 공식과 원리를 한 장의 카드로 정리한 웹앱.**

회원가입도 설치도 없이 브라우저에서 바로 열리고, 홈 화면에 추가하면 오프라인에서도 동작합니다.
모든 수식은 [KaTeX](https://katex.org/)로 렌더링하며, 앱 셸과 폰트까지 저장소에 함께 담아
CDN 장애와 무관하게 같은 화면을 보여 줍니다.

- 사이트: <https://jjoljjol.github.io/sigma-desk/>
- 라이선스: MIT (KaTeX는 별도 MIT, `vendor/katex/LICENSE`)

## 무엇이 들어 있나

| 단계 | 개수 | 범위 |
| --- | ---: | --- |
| 초등 Elementary | 32 | 사칙연산의 법칙, 약수·배수, 분수·소수, 비와 비율, 평면·입체도형, 평균과 가능성 |
| 중등 Middle School | 30 | 소인수분해, 정수·유리수, 방정식·부등식, 일차·이차함수, 피타고라스, 삼각비, 원주각·닮음, 확률과 산포도 |
| 고등 High School | 51 | 다항식, 복소수와 이차방정식, 직선·원, 집합과 명제, 지수·로그, 삼각함수, 수열, 미분·적분, 순열·조합, 확률, 벡터·이차곡선 |
| 대학 University | 37 | ε-δ·로피탈·테일러, 편미분·그래디언트, 다중적분·그린/스토크스/발산 정리, 선형대수(행렬식·고윳값·SVD), 미분방정식과 라플라스, 푸리에, 확률론, 이산수학 |
| **합계** | **150** | 33개 단원 |

각 항목은 다음을 함께 제공합니다.

- `formula` — KaTeX로 렌더링되는 LaTeX 수식
- `summary` — 1~2문장의 핵심 원리
- `variables` — 기호별 뜻
- `example` — 구체적인 수치 예시
- `whenToUse` — 언제 쓰는지
- `relatedIds` — 연관 공식(카드 안에서 바로 이동)

## 기능

- **과정 탭 + 단원 칩 + 실시간 검색**: 공식명·영문명·키워드·기호(`∫`, `π`, `∑`)로 검색
- **암기·복습 모드**: ‘공식 가리기’(수식을 흐리게 가리고 탭해서 확인), ‘해설 가리기’(요약·기호·예시를 가림)
- **즐겨찾기·최근 본 공식**: `localStorage`에만 저장, 서버 전송 없음
- **학습 가이드 · 기호 사전**: 그리스 문자와 수학 기호 읽기 표
- **반응형**: 390×844 모바일 / 1280×800 데스크톱, 다크 모드 대응
- **PWA**: `manifest.webmanifest` + `sw.js`로 오프라인 캐시

## 파일 구조

```
index.html               앱 셸 (AdSense 스크립트 포함)
styles.css               전체 스타일
app.js                   상태·필터·검색·모달·localStorage
data/meta.json           단계와 단원 정의
data/{stage}.json        단계별 공식 원본 데이터
data/formulas.json       위 파일들을 합친 결과(생성물)
assets/data.js           브라우저용 번들(생성물, window.SIGMA_DATA)
vendor/katex/            KaTeX 0.16.11 (css·js·woff2, 로컬 벤더링)
icons/                   PWA 아이콘 192·512·maskable
tools/build_data.py      데이터 병합 → data/formulas.json + assets/data.js
tools/validate_data.py   데이터 검증
tests/unit_test.py       데이터·자산 단위 테스트 (unittest)
tests/e2e.py             Playwright E2E 테스트
tests/render_check.py    수식 전수 렌더 검사
sw.js                    서비스 워커
```

## 공식 추가하기

1. `data/{elementary|middle|high|university}.json` 에 항목을 추가합니다.

```json
{
  "id": "hi-example-rule",
  "stage": "high",
  "topic": "calculus",
  "title": "새 공식",
  "titleEn": "New Rule",
  "formula": "f'(x) = \\lim_{h \\to 0}\\frac{f(x+h)-f(x)}{h}",
  "summary": "핵심 원리 1~2문장. 본문에서는 $x^2$ 처럼 인라인 수식을 쓸 수 있습니다.",
  "variables": [{ "sym": "f'(x)", "mean": "도함수" }],
  "example": "구체적인 수치 예시",
  "whenToUse": "언제 쓰는지",
  "relatedIds": ["hi-derivative-def"],
  "keywords": ["검색어", "keyword"]
}
```

2. 빌드와 검증을 실행합니다.

```bash
python3 tools/build_data.py
python3 tools/validate_data.py
```

`validate_data.py`는 중복 ID, 빈 필드, 단계·단원 불일치, 끊어진 `relatedIds`,
`$` 짝이 맞지 않는 인라인 수식, 제어문자(이스케이프 사고)를 모두 오류로 보고합니다.

## 테스트

```bash
# 데이터·자산 단위 테스트
python3 tests/unit_test.py

# E2E (로컬 서버를 띄운 뒤)
python3 -m http.server 8765 &
python3 tests/e2e.py            # BASE_URL 환경변수로 주소 변경 가능
python3 tests/render_check.py   # 150개 항목의 모든 수식(801개 표현) 전수 렌더 검사
```

E2E는 1280×800·390×844 두 뷰포트에서 KaTeX 실제 DOM 렌더링, `.katex-error` 0건,
검색·과정 탭·단원 필터·공식 가리기·해설 가리기·즐겨찾기 유지·상세 모달·가이드·기호 사전,
`console`/`pageerror` 0건(외부 광고 요청 제외), 가로 스크롤 없음을 확인하고
`downloads/sigma-desk-desktop.png`, `downloads/sigma-desk-mobile.png` 스크린샷을 남깁니다.

KaTeX 렌더링 오류 점검은 브라우저가 필요하므로, 데이터만 고칠 때는
`unit_test.py` + `validate_data.py`로 먼저 확인하고 E2E로 마무리하는 흐름을 권합니다.

## 배포

GitHub Pages(브랜치 `main`, 루트) 정적 배포입니다. 빌드 단계가 없고 모든 경로가 상대 경로라
`https://jjoljjol.github.io/sigma-desk/` 아래에서 그대로 동작합니다.
`sw.js`의 `CACHE` 이름을 올리면 방문자의 캐시가 갱신됩니다.

## 개인정보

즐겨찾기·최근 본 공식·모드 설정은 브라우저 `localStorage`에만 저장되며 어디로도 전송되지 않습니다.
사이트에는 개인 식별 정보(실명·개인 이메일·전화번호)를 넣지 않았습니다.
광고는 Google AdSense(`ca-pub-9123074917105769`) 스크립트만 포함합니다.
