# 나는 스윙댄스가 짱 조아 키링 공구 · 웹앱

스윙댄스 아크릴 키링 공동구매를 위한 **독립 웹앱**입니다.
구매자는 링크로 들어와 신청·조회하고, 운영자는 비밀번호를 걸린 `/admin`에서 주문과 공구 설정을 관리합니다.
구글 시트·별도 서버 없이 **Cloudflare Pages + Pages Functions + D1** 무료 티어로 돌아갑니다.

## 가격 · 2+1 · 수령 규칙 (v2)

- **키링 가격**: 개당 **6,300원** (`price`)
- **2+1 프로모션** (`promo_buy_2_get_1`, 기본 ON): **3개 신청마다 1개 무료**
  - `freeQty = Math.floor(qty / 3)` · `paidQty = qty - freeQty`
  - `itemTotal = paidQty × 6,300원` · `discountAmount = freeQty × 6,300원`
  - 예: 1개 6,300원 / 2개 12,600원 / **3개 12,600원(1개 무료)** / 4개 18,900원 / 5개 25,200원 / **6개 25,200원(2개 무료)** / 12개 50,400원(4개 무료)
- **수령 방법은 두 가지**
  - **직접 수령 (무료)** — `선릉 타임빠` / `서울 다른지역` 중 **하나 이상 체크** (둘 다 체크 가능, 기본 `선릉 타임빠`). 배송비 0원.
  - **타지역 배송** — **7만원 이상 무료배송** (`free_shipping_threshold`, 기본 70,000원), 7만원 미만은 **`+3,000원`** (`shipping_fee`, 기본 3,000원). 주소 입력 필수.
  - 무료배송 기준은 할인 후 **상품 금액(`itemTotal`) ≥ 70,000원**으로 계산합니다. (예: 16개 → 69,300원 + 배송비 3,000원 = 72,300원 / 17개 → 75,600원 무료배송)
- **금액은 서버가 계산**합니다. 클라이언트가 금액·수량 계산 결과를 임의로 보내도 무시하고 D1 설정값으로 다시 계산합니다.
- 구매자 페이지에는 **2+1 입금 금액 계산기**가 있습니다. 수량을 직접 입력하거나 `−`/`+`, 빠른 선택 칩(1·2·3·5·10개)으로 고르면 결제 수량·2+1 증정·배송비·입금할 금액이 즉시 바뀝니다. (2+1이 아직 안 붙는 1·2개는 `1개 × 6,300원 = 6,300원`처럼 간단히 표시, 3개부터 `2+1 증정 N개 무료` 강조 표시 + `1개 더 담으면 1개 무료!`, 타지역 배송이 7만원 미만이면 `XX,XXX원 더 담으면 무료배송` 안내)

## 폴더 구성

```
swing-keyring-order/
├─ index.html              구매자 페이지 (공구 신청 · 2+1 계산기 · 내 신청 확인)
├─ admin.html              관리자 페이지 (로그인 · 주문 관리 · 공구 설정)
├─ style.css               공용 디자인 (컴팩트 모바일 레이아웃)
├─ admin.css               관리자 전용 스타일
├─ common.js               공용 도우미 (금액 계산 · 수량 문구 · 날짜 · 상태 배지 · 복사 · 토스트)
├─ demo.js                 로컬 미리보기 전용 저장소 (localhost에서만 동작)
├─ app.js                  구매자 페이지 로직
├─ admin.js                관리자 페이지 로직
├─ schema.sql              D1 테이블 + 기본 설정 (6,300원 · 2+1 · 배송비 3,000원 · 무료배송 70,000원)
├─ assets/
│  ├─ keyring-main.jpg     히어로 기본 사진 — 새 고화질 원본에서 키링(왼쪽)만 크롭 (스마트톡 없음, 800×1000)
│  ├─ keyring-two.jpg      갤러리용 — 키링 두 개 나란히 (고화질 원본 크롭, 800×988)
│  ├─ keyring-bag.jpg      갤러리용 — 검은 가방에 달아 본 모습 (로고 부분 제외 크롭, 500×1000)
│  ├─ keyring-art.jpg      갤러리용 — 원본 일러스트 (916×1182)
│  └─ fonts/               Pretendard(본문) · Jua(제목) — 파일 내장이라 오프라인에서도 동일
├─ functions/
│  ├─ _lib/
│  │  ├─ http.js           JSON 응답 · 요청 파싱 · 쿠키 도우미
│  │  ├─ auth.js           비밀번호 비교 · HMAC 서명 토큰/쿠키
│  │  ├─ settings.js       기본 설정값 · D1 settings 읽기/쓰기 · 신청 수량 집계
│  │  └─ orders.js         2+1·배송비 금액 계산 · 수령 장소 정규화 · 주문 행 변환 · KPI 계산
│  └─ api/
│     ├─ config.js                 GET  /api/config
│     ├─ orders.js                 POST /api/orders
│     ├─ lookup.js                 POST /api/lookup
│     └─ admin/
│        ├─ login.js               POST /api/admin/login
│        ├─ logout.js              POST /api/admin/logout
│        ├─ config.js              PUT  /api/admin/config
│        └─ orders/
│           ├─ index.js            GET  /api/admin/orders
│           └─ [id].js             PATCH·DELETE /api/admin/orders/:id
└─ previews/               미리보기 스크린샷 (모바일 390×844 · 2x)
```

## 배포 순서 (GitHub → Cloudflare Pages → D1)

### 1) GitHub 저장소에 올리기
1. `https://github.com/new?name=swing-keyring-order&visibility=public` 에서 저장소를 만듭니다.
2. 이 폴더(`swing-keyring-order/`)의 **안쪽 파일들이 저장소 최상위**에 오도록 올립니다. (`index.html`이 바로 루트에 있어야 합니다.)

### 2) Cloudflare Pages 프로젝트 만들기
1. Cloudflare 대시보드 → **Workers & Pages → Create → Pages → Connect to Git**.
2. 저장소 `swing-keyring-order` 선택.
3. 빌드 설정은 다음과 같이 비워 둡니다.
   - Framework preset: `None`
   - Build command: (비움)
   - Build output directory: `/` (또는 `.`)
4. **Save and Deploy** → `https://swing-keyring-order.pages.dev` 같은 주소가 생깁니다.
   - `functions/` 폴더는 자동으로 Pages Functions가 됩니다.

### 3) D1 데이터베이스 만들기 + 스키마 적용
1. Cloudflare 대시보드 → **Storage & Databases → D1 → Create** → 이름 예: `swing-keyring-db`.
2. DB를 연 뒤 **Console** 탭에 루트의 `schema.sql` 내용을 통째로 붙여 넣고 실행합니다.
   - 터미널을 쓴다면: `npx wrangler d1 execute swing-keyring-db --remote --file=./schema.sql`
   - `orders`(신청 내역: `qty`, `paid_qty`, `free_qty`, `unit_price`, `item_total`, `discount_amount`, `delivery_type`, `pickup_place`, `address`, `shipping_fee`, `total_amount` 등)와 `settings`(공구 설정, 기본값 포함) 테이블이 생깁니다.
   - 이전 버전의 `schema.sql`을 이미 실행한 DB가 있다면(신청 내역이 없을 때) `DROP TABLE IF EXISTS orders;` 후 다시 실행하세요.

### 4) Pages 프로젝트에 D1 바인딩 연결
1. Pages 프로젝트 → **Settings → Bindings → Add → D1 database**.
2. Variable name: **`DB`** (정확히 이 이름)
3. D1 database: 위에서 만든 `swing-keyring-db` 선택.
4. Environment가 **Production**과 **Preview** 모두에 추가되도록 확인합니다.
5. 바인딩을 추가하면 자동으로 다시 배포되거나, **Deployments → ⋯ → Retry deployment**로 재배포합니다.

### 5) 관리자 비밀번호(비밀 변수) 넣기
Pages 프로젝트 → **Settings → Variables and Secrets → Add**:

| 이름 | 값 | 비고 |
| --- | --- | --- |
| `ADMIN_PASSWORD` | 원하는 관리자 비밀번호 | **필수** · Secret 선택 |
| `TOKEN_SECRET` | 길고 무작위인 문자열 | 선택 · 비우면 `ADMIN_PASSWORD`로 서명해요 |

> 💡 꼭 **Secret** 타입으로 넣고, 바꾼 뒤에는 **다시 배포**해야 반영됩니다.

### 6) 확인
- 구매자 페이지: `https://<프로젝트>.pages.dev/`
- 관리자 페이지: `https://<프로젝트>.pages.dev/admin` (Cloudflare Pages가 `admin.html`을 `/admin` 클린 URL로 서빙합니다)
- 관리자로 로그인 → **공구 설정** 탭에서 가격(6,300원)·2+1 적용·배송비(3,000원)·무료배송 기준 금액(70,000원)·선릉 타임빠 안내·마감일·계좌·공지·진행 상태를 실제 값으로 바꾸고 저장합니다.
- 테스트 신청 1건을 넣어 입금 확인 → 삭제까지 해 본 뒤, 실제 신청을 받으세요. (테스트 데이터는 **삭제** 버튼으로 지울 수 있어요.)

## API 요약

| 메서드 | 경로 | 인증 | 설명 |
| --- | --- | --- | --- |
| GET | `/api/config` | — | 공구 설정 + 누적 `totalQty`, `paidQty`, `freeQty`, `orderCount` (취소 제외) |
| POST | `/api/orders` | — | 신청 접수 · 서버에서 2+1/배송비/합계 계산 · `SW-XXXX` 신청번호 발급 |
| POST | `/api/lookup` | — | 닉네임 + 연락처 뒤 4자리로 본인 신청 조회 (연락처 전체·주소는 반환하지 않음, 수량/금액/수령지 포함) |
| POST | `/api/admin/login` | — | 비밀번호 확인 후 12시간 짜리 HttpOnly 서명 쿠키 발급 |
| POST | `/api/admin/logout` | 쿠키 | 로그아웃 (쿠키 삭제) |
| GET | `/api/admin/orders` | 관리자 | 전체 신청 내역 + KPI 요약 (`totalQty`/`paidQty`/`freeQty` 포함) |
| PATCH | `/api/admin/orders/:id` | 관리자 | `status`(pending/paid/delivered/canceled) · `adminNote` 수정 |
| DELETE | `/api/admin/orders/:id` | 관리자 | 신청 삭제 |
| PUT | `/api/admin/config` | 관리자 | 공구 설정 저장 |

### POST /api/orders 요청 본문

```json
{
  "name": "스윙걸",
  "phone": "01012345678",
  "qty": 3,
  "deliveryType": "direct",
  "pickupPlaces": ["seolleung"],
  "address": "",
  "depositorName": "스윙걸",
  "memo": "",
  "privacyAgreed": true
}
```

- `deliveryType: "direct"` → `pickupPlaces`에 `"seolleung"`(선릉 타임빠) / `"seoul"`(서울 다른지역) 중 1개 이상. 저장은 `pickup_place`에 `'선릉 타임빠'`, `'서울 다른지역'`, `'선릉 타임빠, 서울 다른지역'` 형태.
- `deliveryType: "other"` → `address` 5자 이상 필수. `pickup_place`는 빈 값.
- `totalAmount`·`paidQty`·`freeQty`·`discountAmount`·`shippingFee`·`itemTotal`·`unitPrice`를 요청에 넣어도 **무시**하고 서버가 계산합니다.

## 공구 설정 값 (`settings` 테이블 · 관리자 '공구 설정' 탭)

| 키 | 기본값 | 설명 |
| --- | --- | --- |
| `title` | 나는 스윙댄스가 짱 조아 키링 공구 | 페이지 제목 |
| `price` | 6300 | 키링 1개 가격(원) |
| `promo_buy_2_get_1` | true | **2+1 적용** (3개마다 1개 무료). false면 증정 없음 |
| `shipping_fee` | 3000 | 타지역 배송 기본 배송비(원). 직접 수령은 항상 0원 |
| `free_shipping_threshold` | 70000 | 타지역 배송 무료배송 기준 (할인 후 상품 금액 이상이면 무료) |
| `deadline` | 2027-01-06T23:59:00+09:00 | 신청 마감 (한국 시간). 공구 진행 기간은 2026-12-23 ~ 2027-01-06 (15일간) |
| `minQty` | 30 | 최소 수량 (진행률 바 기준) |
| `maxPerPerson` | 20 | 1인 최대 수량 |
| `bankName` / `bankAccount` / `bankHolder` | (빈 값) | 입금 계좌 — 처음엔 비어 있고, **관리자 설정에서 입력**하면 신청 완료 화면에 표시됩니다. |
| `pickupInfo` | 선릉 타임빠 · 서울 다른지역 직접 수령 (시간은 마감 후 공지) | **선릉 타임빠 안내** (직접 수령 장소 안내 문구) |
| `notice` | 입금 확인은 보통 하루 안에 처리돼요… | 상단 공지 |
| `open` | true | false로 바꾸면 신청 폼이 닫힘 (조회는 계속 가능) |

## 수량 표기 · 관리자 화면

- 모든 화면에서 수량은 **총 수량 + 2+1 내역**으로 표시합니다: `총 3개 (결제 2개 + 증정 1개)` / 2+1이 없으면 `총 2개`.
- **관리자 KPI 맨 앞 카드**에 **총 제작/필요 수량(발주 수량)** 을 `총 N개`로 크게 보여 주고, 아래에 `결제 M개 · 2+1 증정 K개`를 함께 표시합니다.
- 주문 카드에는 `총 N개`, `결제 M개 + 증정 K개`, `직접 수령`/`타지역 배송` + 수령 장소(`선릉 타임빠` / `서울 다른지역` / 둘 다), 금액 계산 내역(`결제 M개 × 6,300원 = … · 2+1 증정 K개 무료 (-…) · 배송비 …`)이 표시됩니다.
- **CSV 내보내기** 열: `신청번호, 닉네임, 연락처, 총수량(제작), 결제수량, 증정수량(2+1), 수령방법, 수령장소, 주소, 입금자명, 단가, 상품금액, 2+1할인금액, 배송비, 합계금액, 상태, 메모, 관리자메모, 신청일시`.

## 동작 메모 · 주의사항

- **금액은 서버가 계산**합니다. 클라이언트가 보낸 금액은 쓰지 않고, D1의 설정값으로 정합니다(2+1 증정 → 상품 금액 → 배송비 → 합계).
- **신청번호**는 `SW-` + 헷갈리지 않는 문자 4자리(예: `SW-7K2M`)이며 중복되지 않게 발급합니다.
- **마감·닫힘 처리**: `open=false`이거나 마감 일시가 지나면 서버가 신청을 거절합니다. 관리자가 마감 일시를 늘리거나 `진행중`으로 다시 켜면 바로 열립니다.
- **조회 개인정보**: 조회는 닉네임+뒷자리 4자리로만 찾고, 응답에는 신청번호·닉네임·수량(`qty`, `paidQty`, `freeQty`)·수령방법·수령장소·금액 내역·상태·입금자명·신청일·메모만 담습니다. 연락처 전체·주소는 돌려주지 않으며, 관리자만 볼 수 있습니다.
- **관리자 쿠키**는 `HttpOnly + Secure + SameSite=Strict`라 Cloudflare Pages(HTTPS)에서만 동작합니다.
- **미리보기 모드**: `localhost` / `127.0.0.1` / `file:`로 열고 `/api`가 없을 때만 켜지는 로컬 저장(localStorage) 모드입니다. 상단에 `미리보기 모드` 배지가 붙고 샘플 4건이 들어 있습니다. **배포된 사이트에서는 서버·D1에 오류가 나도 절대 데모 데이터로 대체하지 않습니다.**
- **상품 사진**: 새로 받은 고화질 원본 4장만 사용합니다. `keyring-main.jpg`는 키링과 스마트톡이 함께 찍힌 원본에서 **왼쪽 키링만** 크롭해 스마트톡이 전혀 보이지 않습니다. `keyring-bag.jpg`는 가방 로고 부분을 잘라낸 크롭입니다. 히어로 사진 아래 썸네일 4개(단품·두 개·가방·원본 일러스트)로 바꿔 볼 수 있습니다.
- **공유 미리보기(OG 이미지)**: `index.html`의 `og:image`는 지금 상대 경로(`assets/keyring-main.jpg`)입니다. 카카오톡 공유 썸네일까지 원하면 배포 후 `https://<프로젝트>.pages.dev/assets/keyring-main.jpg`로 바꿔 주세요.

## 로컬에서 미리보기

```bash
# 1) 미리보기 모드 (서버 없이 화면·흐름 확인, localStorage에만 저장)
cd swing-keyring-order
python3 -m http.server 8000
# → http://localhost:8000/  ·  http://localhost:8000/admin.html (아무 비밀번호나 입력)

# 2) 실제 Functions + D1로 로컬 실행 (선택 · Node 필요)
npx wrangler pages dev . --d1=DB=<로컬 D1 이름 또는 ID> --binding ADMIN_PASSWORD=test1234
```

미리보기 화면(모바일 390×844 기준)은 `previews/` 폴더에 있습니다.

- `previews/preview-order.png` — 신청 탭 (컴팩트 히어로 · 2+1 계산기 · 신청 폼)
- `previews/preview-lookup.png` — 내 신청 확인 탭 (샘플 조회 결과)
- `previews/preview-admin.png` — 관리자 대시보드 (총 제작/필요 수량 KPI + 샘플 데이터)
