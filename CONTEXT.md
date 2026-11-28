# PROJE ANAYASASI: Kampüs QR Arıza, Bakım ve Destek Asistanı

## 1. Proje Özeti ve Kısıtlar
- 3 saatlik hackathon için geliştirilen, kurulum gerektirmeyen QR tabanlı kampüs arıza bildirim ve kapalı döngü bakım takip sistemi.
- İki kişi paralel geliştiriyor: `backend/` (Kişi A - FastAPI + SQLite) ve `frontend/` (Kişi B - React Native Expo iOS/Android).
- KESİN KAPSAM:
  1. QR ile Sıfır Giriş & Otomatik Konum/Cihaz Tanıma (`assetId`, `building`, `room`, `device`). Login/Register YOK.
  2. Mükerrer Bildirim Önleme: Aynı `assetId` için açık (`status != 'closed'`) kayıt varsa yeni form yerine mevcut durum ve `+1 Ben de Etkileniyorum` butonu gösterilir. Teknisyen listesi `affectedCount` yüksekten düşüğe sıralanır.
  3. Kapalı Döngü Takip ve Onarım Kanıtı: `reported -> assigned -> waiting_part -> resolved_pending_approval -> closed`. Teknisyen `resolved_pending_approval` yaptığında zorunlu çözüm fotoğrafı (.png/.jpg) yükler; bildiren/takip eden kişi fotoğrafı görerek "Evet, Sorun Çözüldü" (`closed`) veya "Hayır, Devam Ediyor" (`reported`) onayı verir.

## 2. KESİN YASAKLAR
- Login, Register, Şifre, JWT, Rol Yetkilendirme EKLEME.
- Ders programı entegrasyonu veya bağlam tabanlı akıllı önceliklendirme EKLEME.
- Cihaz bakım geçmişi/karnesi, önleyici bakım grafikleri, akıllı birim yönlendirme, ürün içi AI/LLM çağrısı veya IoT EKLEME.
- WebSocket EKLEME (3 saniyede bir polling kullanılacak).

## 3. Kesin Veri Sözleşmesi
- QR URL / Deep Link Formatları:
  - `kampusqr://report?assetId=M204-PROJ&building=Mühendislik&room=M-204&device=Projeksiyon`
  - `https://.../report?assetId=M204-PROJ&building=Mühendislik&room=M-204&device=Projeksiyon`
- Status Değerleri:
  - `reported` (Bildirildi)
  - `assigned` (Teknisyen Atandı)
  - `waiting_part` (Parça Bekleniyor)
  - `resolved_pending_approval` (Çözüldü - Onay Bekliyor)
  - `closed` (Tamamlandı)

### API Endpoint'leri
- `GET    /api/health` -> `200: { "status": "ok" }`
- `GET    /api/tickets/active?assetId={assetId}` -> `200: { "ticket": Ticket | null }`
- `GET    /api/tickets` -> `200: { "tickets": Ticket[] }`
- `GET    /api/tickets/{id}` -> `200: { "ticket": Ticket }` | `404`
- `POST   /api/tickets` -> `201: { "ticket": Ticket, "duplicatePrevented": false }` | aktif varsa `200: { "ticket": Ticket, "duplicatePrevented": true }`
- `POST   /api/tickets/{id}/upvote` -> `200: { "ticket": Ticket }` (`closed` ise `400`)
- `PATCH  /api/tickets/{id}/status` -> `{ status, resolutionPhotoUrl?, resolutionNote? }` -> `200: { "ticket": Ticket }`
- `POST   /api/tickets/{id}/verify` -> `{ approved, feedback? }` -> `200: { "ticket": Ticket }`
- `POST   /api/upload` -> Multipart `file` (`jpg`, `jpeg`, `png`, `webp`) -> `200: { "url": "/uploads/{filename}" }`
- `POST   /api/demo/reset` -> `200: { "message": "Demo verileri sıfırlandı", "count": 4 }`
  - ÖNEMLİ: Seed görseli React Native uyumluluğu için kesinlikle `.png` veya `.jpg` olmalıdır (`seed_resolved.png`), `.svg` KULLANMA!
  - ÖNEMLİ: `M204-PROJ` seed kayıtları arasında OLMAYACAK.
