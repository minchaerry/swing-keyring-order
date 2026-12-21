-- 스윙 키링 공구 웹앱 · Cloudflare D1 스키마 (v2: 6,300원 · 2+1 · 직접 수령/타지역 배송)
-- Cloudflare 대시보드 → Storage & Databases → D1 → 해당 DB → Console 에 붙여 넣고 실행하세요.
-- (또는 터미널: npx wrangler d1 execute <D1_이름> --remote --file=./schema.sql)

-- 1) 신청 내역
CREATE TABLE IF NOT EXISTS orders (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  order_code        TEXT    NOT NULL UNIQUE,             -- 예: SW-7K2M
  name              TEXT    NOT NULL,                    -- 닉네임
  phone             TEXT    NOT NULL,                    -- 숫자만 저장 (예: 01012345678)
  phone_last4       TEXT    NOT NULL,                    -- 조회용 연락처 뒷자리 4자리
  qty               INTEGER NOT NULL DEFAULT 1 CHECK (qty >= 1),     -- 총 수량 (결제 + 증정)
  paid_qty          INTEGER NOT NULL DEFAULT 1 CHECK (paid_qty >= 1), -- 결제 수량 (2+1 증정 제외)
  free_qty          INTEGER NOT NULL DEFAULT 0 CHECK (free_qty >= 0), -- 2+1 증정 수량 (3개마다 1개 무료)
  unit_price        INTEGER NOT NULL,                    -- 주문 시점 단가 (기본 6,300원)
  item_total        INTEGER NOT NULL,                    -- paid_qty × unit_price
  discount_amount   INTEGER NOT NULL DEFAULT 0,          -- free_qty × unit_price (2+1 증정 할인)
  delivery_type     TEXT    NOT NULL DEFAULT 'direct' CHECK (delivery_type IN ('direct', 'other')),
                                                         -- direct: 직접 수령 (선릉 타임빠 / 서울 다른지역) · other: 타지역 배송
  pickup_place      TEXT    NOT NULL DEFAULT '',         -- 직접 수령 장소: '선릉 타임빠' / '서울 다른지역' / '선릉 타임빠, 서울 다른지역'
  address           TEXT    NOT NULL DEFAULT '',         -- 타지역 배송일 때만 채워짐
  depositor_name    TEXT    NOT NULL,                    -- 입금자명
  memo              TEXT    NOT NULL DEFAULT '',
  shipping_fee      INTEGER NOT NULL DEFAULT 0,          -- 타지역 배송비 (기본 3,000원 · 무료배송 기준 이상이면 0원)
  total_amount      INTEGER NOT NULL,                    -- item_total + shipping_fee (서버가 계산)
  status            TEXT    NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'delivered', 'canceled')),
  admin_note        TEXT    NOT NULL DEFAULT '',
  created_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_lookup  ON orders (phone_last4, name);
CREATE INDEX IF NOT EXISTS idx_orders_status  ON orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at);

-- 2) 공구 설정 (key-value, 값은 JSON 텍스트)
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- 기본 설정 (관리자 페이지의 '공구 설정'에서 그대로 바꿀 수 있습니다)
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('title',                   '"나는 스윙댄스가 짱 조아 키링 공구"'),
  ('price',                   '6300'),
  ('promo_buy_2_get_1',       'true'),
  ('shipping_fee',            '3000'),
  ('free_shipping_threshold', '70000'),
  ('deadline',                '"2027-01-06T23:59:00+09:00"'),
  ('minQty',                  '30'),
  ('maxPerPerson',            '20'),
  ('bankName',                '""'),
  ('bankAccount',             '""'),
  ('bankHolder',              '""'),
  ('pickupInfo',              '"선릉 타임빠 · 서울 다른지역 직접 수령 (시간은 마감 후 공지)"'),
  ('notice',                  '"입금 확인은 보통 하루 안에 처리돼요. 수령 일정은 신청 마감 뒤 따로 공지할게요."'),
  ('open',                    'true'),
  ('updatedAt',               '""');

-- 이전 버전 schema.sql을 이미 실행한 DB가 있다면(신청 내역이 없을 때) orders 테이블만 지우고 다시 실행하세요.
-- DROP TABLE IF EXISTS orders;
