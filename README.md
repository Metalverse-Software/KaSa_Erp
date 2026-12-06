# KaSa ERP

Cafe, restoran ve mağazalar için **çok kiracılı (multi-tenant) hızlı satış + ERP** web uygulaması.
Dokunmatik ekran, tablet ve telefonda çalışır; gece ve gündüz teması vardır.

| Kasa | Ödeme | Reçete |
|---|---|---|
| ![Kasa](docs/screenshots/02-pos.png) | ![Ödeme](docs/screenshots/03-pay.png) | ![Reçete](docs/screenshots/07-recipe.png) |
| **Masalar** | **Mutfak** | **Gelir & Gider** |
| ![Masalar](docs/screenshots/05-tables.png) | ![Mutfak](docs/screenshots/06-kitchen.png) | ![Finans](docs/screenshots/09-finance.png) |
| **Gece modu** | **Telefon** | **QR menü** |
| ![Gece](docs/screenshots/10-pos-dark.png) | ![Telefon](docs/screenshots/12-mobile-pos.png) | ![QR menü](docs/screenshots/14-qr-menu.png) |

## MVP'de neler var

- **Firma kaydı (tenant):** Her işletme kendi verisini görür. Kayıtta "Cafe / Restoran" veya "Mağaza / Giyim" seçilir; istenirse örnek ürün, reçete ve masalarla başlar.
- **Kullanıcı ve rol yetkileri:** Yönetici, Kasiyer, Garson, Mutfak rolleri hazır gelir; yeni rol açılıp 11 yetki tek tek verilebilir.
- **Ürün, kategori, görsel:** Kategori rengi ve simgesi, ürün görseli (tarayıcıda küçültülür), KDV oranı, barkod.
- **Reçete (çok seviyeli):** Hammadde → yarı mamul → satış ürünü. Maliyet reçeteden otomatik hesaplanır, kâr oranı anında görünür. Döngü engellenir.
- **Stok:** Satış ödendiğinde reçete açılır ve bileşenler stoktan düşer. Stok girişi (ağırlıklı ortalama maliyet), sayım, fire ve **üretim** (önceden hazırlanan yarı mamuller için). Kritik stok uyarısı, hareket geçmişi.
- **Kasiyer ekranı:** Büyük dokunmatik ürün kartları, kategori ve barkod/ad ile arama, kalem notu (az şekerli vb.), indirim (% veya ₺), nakit/kart ve parçalı ödeme, para üstü, 80 mm fiş yazdırma.
- **Masa yönetimi:** Bölge ve masalar, dolu masada tutar ve süre, masaya sipariş ekleme, masa taşıma ve hesap birleştirme.
- **Mutfak ekranı:** Sesli yeni sipariş uyarısı, kalem durumu (Yeni → Hazırlanıyor → Hazır → Servis), bekleme süresine göre renk.
- **Gelir & gider:** Günlük / dönemlik satış, ödeme tipleri, en çok satanlar, malzeme maliyeti, brüt kâr, elle gelir-gider kaydı ve net sonuç.
- **QR menü:** `/m/<firma-kodu>` adresinde salt görüntüleme menü; masa başına QR kodları yazdırılabilir.

**Sonraki sürüm:** cari hesap, personel, asorti (renk/beden). Veri modeli asortiye hazır (`ProductVariant`: renk, beden, barkod, stok).

## Yapı

```
apps/api        Fastify 5 + Prisma 6 + PostgreSQL, JWT, zod
apps/web        React 18 + Vite + Tailwind, TanStack Query
packages/shared Yetki kodları ve ortak sabitler
```

- **Çok kiracılık:** Tek veritabanı, her tabloda `tenantId`. Token'da firma kimliği taşınır; tüm sorgular buna göre sınırlanır. Testte bir firmanın başka firmanın ürününü değiştiremediği doğrulanır.
- **Reçete kuralları** (`apps/api/src/lib/recipe.ts`):
  - Reçeteli satış ürünü satılınca reçetesi açılır.
  - Yarı mamulde "önceden üretilip stokta tutulur" açıksa (ör. köfte) kendi stoğundan düşer ve **Stok > Üretim** ile stoğa girilir; kapalıysa (ör. sos) kullanıldığı anda hammaddeleri düşer.
  - Reçetesiz ve stok takipli ürünler (ör. şişe su) kendi stoğundan düşer.
  - Stok, sipariş **tamamen ödendiğinde** düşer. Negatif stoğa izin verilir (satış durmasın diye).

## Geliştirme

Gereken: Node 22, pnpm 10, PostgreSQL 16.

```bash
cp .env.example .env          # Windows: copy .env.example .env
pnpm install
pnpm db:deploy                # tabloları oluşturur (şema değiştirirken: pnpm db:migrate)
pnpm db:seed                  # demo firma: demo@kasa.local / demo123
pnpm dev                      # API :4000, web :5173
```

Diğer demo kullanıcılar: `kasa@kasa.local` (Kasiyer), `mutfak@kasa.local` (Mutfak); şifre `demo123`.

Testler (gerçek veritabanı ister): `pnpm test`

## Sunucuya kurulum (Docker)

```bash
cp .env.example .env   # JWT_SECRET ve POSTGRES_PASSWORD'ü mutlaka değiştir
docker compose up -d --build
```

Uygulama `WEB_PORT` (varsayılan 8080) üzerinden açılır; önüne alan adı ve HTTPS için Nginx/Caddy konabilir. API açılışta veritabanı göçlerini kendisi uygular.

## Bilinen sınırlar (MVP)

- Çevrimdışı satış yok; internet gerekir.
- e-Fatura / e-Arşiv / ÖKC entegrasyonu yok; basılan fiş bilgi fişidir.
- Görseller veritabanında saklanır (küçültülmüş JPEG). Büyük kataloglarda ileride nesne depolamaya taşınmalı.
- Mutfak ekranı 5 sn'de bir yenilenir (WebSocket yok).
- Yetki değişikliği kullanıcının bir sonraki sayfa yenilemesinde geçerli olur.
