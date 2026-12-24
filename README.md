# Hyperdoctor MediLog

의료인을 위한 진료 타이머 & 다이어리 PWA
→ https://medilog.hyperdoctor.app

---

## 배포 순서 (처음 한 번만)

### 1. GitHub 저장소 만들기

1. GitHub에서 **New repository** → 이름 `medilog` → **Public** → Create
2. 이 폴더의 파일 전체를 그 저장소에 올립니다.

터미널을 쓰신다면 이 폴더에서:

```bash
git init
git add .
git commit -m "Hyperdoctor MediLog 첫 배포"
git branch -M main
git remote add origin https://github.com/<본인아이디>/medilog.git
git push -u origin main
```

> `node_modules` 와 `dist` 는 `.gitignore` 에 있어서 올라가지 않습니다. 정상입니다.

### 2. GitHub Pages 켜기

저장소 → **Settings** → **Pages** →
**Source** 를 `Deploy from a branch` 가 아니라 **`GitHub Actions`** 로 선택합니다.

이렇게 하면 `main` 에 푸시할 때마다 `.github/workflows/deploy.yml` 이 자동으로 빌드 & 배포합니다.
(저장소 **Actions** 탭에서 진행 상황을 볼 수 있습니다. 초록 체크가 뜨면 성공)

### 3. 서브도메인 연결 (medilog.hyperdoctor.app)

**3-1. DNS 설정** — `hyperdoctor.app` 도메인을 구매한 곳(가비아, Cloudflare, 후이즈 등)의 DNS 관리 화면에서 레코드를 추가합니다.

| 타입 | 이름(호스트) | 값 |
|---|---|---|
| CNAME | `medilog` | `<본인아이디>.github.io` |

> 값 끝의 마침표(`.`)는 업체에 따라 자동으로 붙습니다. 그대로 두세요.
> Cloudflare를 쓰신다면 **Proxy 상태를 "DNS only"(회색 구름)** 로 두세요. 주황 구름이면 GitHub의 인증서 발급이 실패합니다.

**3-2. GitHub 쪽 설정** — Settings → Pages → **Custom domain** 에 `medilog.hyperdoctor.app` 입력 → Save.

DNS 확인이 끝나면(보통 몇 분~수 시간) **Enforce HTTPS** 체크박스가 활성화됩니다. 반드시 체크하세요.
**HTTPS가 아니면 PWA 설치와 알림 권한이 작동하지 않습니다.**

> 참고: GitHub Actions 방식으로 배포할 때는 `public/CNAME` 파일이 무시됩니다.
> 도메인은 위 Settings → Pages → Custom domain 칸에 직접 입력해야 하며, 이 설정은 재배포해도 유지됩니다.

---

## 월간 다이어리와 터치 조작

- 일반 실행은 월간으로 시작합니다. 브리핑의 날짜 링크는 일간으로 연결하고 `?view=day`, `?view=week`, `?view=month` 지정을 우선합니다.
- 달력을 좌우로 쓸거나 화살표로 달을 바꿉니다. 날짜를 선택하면 일지와 할 일을 볼 수 있고 같은 날짜를 다시 누르면 일간 화면으로 이동합니다.
- 선택한 날 카드에서 할 일을 추가하고 체크할 수 있습니다. 오른쪽 손잡이를 원하는 날짜로 끌거나 손잡이를 눌러 날짜를 고릅니다. 이동해도 완료 상태와 다른 기록은 유지됩니다.
- 돋보기로 일지 본문, 태그, 할 일, 시간 블록, 타이머 이름을 기기 안에서 검색합니다. 검색어는 저장하지 않습니다.
- 앱 내 탭을 전환해도 타이머가 유지됩니다. 창을 닫거나 새로고침하면 초기화됩니다.
- 설정에서 햅틱, 강한 진동, 조작 효과음, 입체 모션을 바꿉니다. 조작 효과음은 기본 꺼짐입니다. 타이머 종료 알림은 별개입니다. 터치 설정은 기기별 `medilog-touch-v1`에만 저장합니다.
- 조작 패턴과 아이콘, 짧은 효과음에는 Anti-A 3D Haptics 자산을 적용했습니다. 진동 API가 없는 기기에서는 web-haptics를 사용하며 기기·브라우저에 따라 시각 피드백만 작동할 수 있습니다.

## 기록 저장 방식과 백업

기록은 서버로 보내지 않고 **브라우저 저장소(localStorage)** 에만 남습니다. 진료 내용이
밖으로 나가지 않는 대신, 아래 상황에서는 통째로 사라집니다.

- 사파리/크롬에서 방문기록·사이트 데이터 삭제
- 기기 교체, 브라우저 교체
- iOS 사파리에서 홈 화면에 추가하지 않은 채 오래 방문하지 않은 경우

그래서 앱에 다음을 두었습니다.

| 기능 | 위치 | 하는 일 |
|---|---|---|
| 내보내기 | 상단 [백업] | JSON(복원용) · CSV(엑셀용) · 공유 시트 · 클립보드 복사 |
| 가져오기 | 상단 [백업] → 가져오기·복원 | JSON 파일 또는 붙여넣기로 되돌리기 |
| 백업 알림 | 자동 | 정해둔 기간 동안 백업이 없으면 앱을 열 때 배너로 알림 |

- 알림 주기는 백업 화면에서 **주 1회 / 2주에 한 번(기본) / 월 1회 / 알리지 않음** 중 고를 수 있습니다.
- **JSON 내보내기·공유·복사**만 "백업했음"으로 칩니다. CSV는 복원할 수 없어 주기가 초기화되지 않습니다.
- 관련 저장 키: `backup-meta` (`lastBackupAt`, `intervalDays`, `snoozedUntil`)

### 복원 방식 (같은 날짜가 양쪽에 있을 때)

복원 전에 둘 중 하나를 고릅니다. 판단은 **날짜 단위**입니다.

| | 겹치는 날짜 | 백업에만 있는 날짜 | 지금 기기에만 있는 날짜 |
|---|---|---|---|
| **병합** (기본) | 지금 기기 내용 유지 | 추가 | 유지 |
| **덮어쓰기** | 백업 내용으로 교체 | 추가 | 유지 |

- 기본값은 기록을 지우지 않는 **병합**입니다. 패널을 닫았다 열면 다시 병합으로 돌아옵니다.
- **덮어쓰기**는 겹치는 날짜가 있을 때만 확인창을 띄우고, 취소하면 아무것도 반영하지 않습니다.
- 주/월 메모와 시간블록 템플릿에도 같은 방식이 적용됩니다.
- 타이머 세션은 고유 id를 가진 개별 기록이라 충돌 개념이 없어 **두 방식 모두 합치고** id로 중복을 걸러냅니다.

---

## 앱을 수정한 뒤 다시 배포하기

1. 코드 수정
2. `git add . && git commit -m "수정 내용" && git push`
3. 끝. Actions가 알아서 배포합니다.

**중요:** 앱을 수정해 배포할 때는 `public/sw.js` 맨 위의 캐시 버전을 올려주세요.

```js
const CACHE = 'medilog-v1';   // → 'medilog-v2' 로 변경
```

안 올리면 이용자 브라우저가 예전 버전을 계속 보여줍니다.

---

## 내 컴퓨터에서 미리 보기

```bash
npm install       # 처음 한 번만
npm run dev       # http://localhost:5173
```

빌드 결과를 확인하려면:

```bash
npm run build
npm run preview
```

> 개발 서버에서는 오래된 코드가 남지 않도록 서비스워커를 등록하지 않습니다. 오프라인 동작은 빌드 후 `npm run preview`에서 확인합니다. 날짜 계산, 할 일 이동, 검색과 햅틱 검사는 `node --test tests/*.test.js`로 실행합니다.

---

## Google AdSense 붙이기

1. 사이트가 실제로 열리는 것을 확인합니다.
2. [Google AdSense](https://adsense.google.com) 에 `medilog.hyperdoctor.app` 등록 → 심사 신청
3. 승인되면 발급받은 게시자 ID(`ca-pub-...`)를 `index.html` 의 주석 처리된 스크립트에 넣고 주석을 해제합니다.
4. 광고를 사용할 때만 `src/App.jsx`의 푸터 위에 승인된 광고 단위를 배치합니다.

### 차단 권장 카테고리 (승인 후 AdSense → 브랜드 안전 → 카테고리 차단)

- 건강 보조제 · 다이어트 제품
- 대체의학 · 민간요법
- 성인 · 데이팅
- 도박 · 복권
- 대출 · 고수익 투자 권유

의료기기, 의학 서적·학회, 의료 소프트웨어, 보험, 일반 소비재는 **허용 유지**하세요. 너무 많이 차단하면 광고 단가가 떨어집니다.

---

## 폴더 구조

```
medilog/
├─ index.html                  메타태그 · 공유 미리보기 · 애드센스 자리
├─ package.json / vite.config.js
├─ src/
│  ├─ App.jsx                  앱 본체, 타이머, 통계와 백업
│  ├─ MonthDiary.jsx           월간 화면과 검색
│  ├─ calendar.js / diary.js   날짜 계산과 기존 기록 형식 호환
│  ├─ Touch.jsx / anti/        터치 설정과 Anti-A 조작 피드백
│  ├─ main.jsx                 진입점 + 서비스워커 등록
│  └─ index.css
├─ public/
│  ├─ manifest.webmanifest     PWA 설치 정보
│  ├─ sw.js                    서비스워커 (오프라인 + 알림 클릭)
│  ├─ CNAME                    medilog.hyperdoctor.app
│  ├─ privacy.html             개인정보처리방침 (애드센스 필수)
│  ├─ og-image.png             카톡/커뮤니티 공유 미리보기 이미지
│  ├─ icon-*.png               앱 아이콘
│  ├─ robots.txt / sitemap.xml
│  └─ .nojekyll
└─ .github/workflows/deploy.yml  자동 배포
```
