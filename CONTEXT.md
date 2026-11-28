# PROJE ANAYASASI: Kampüs QR Arıza, Bakım ve Destek Asistanı

**KİŞİ A: BEKİR** · **KİŞİ B: BARTU**

## 1. Proje Özeti ve Kısıtlar
- 3 saatlik hackathon için geliştirilen, kurulum gerektirmeyen QR tabanlı kampüs arıza bildirim ve kapalı döngü bakım takip sistemi.
- İki kişi paralel geliştiriyor: `backend/` (Kişi A) ve `frontend/` (Kişi B).
- KESİN KAPSAM:
  1. QR URL parametreleri ile sıfır giriş (login yok), otomatik konum ve cihaz tanıma.
  2. Mükerrer bildirim önleme: Aynı cihazda (`assetId`) aktif kayıt varsa yeni form yerine mevcut kayıt durumu ve `+1 Ben de Etkileniyorum` butonu gösterilir. Teknisyen listesi `affectedCount` yüksekten düşüğe sıralanır.
  3. Kapalı döngü takip ve onarım kanıtı: Teknisyen işi çözdüğünde zorunlu "Çözüm Fotoğrafı" yükler; bildiren/takip eden kişi bu fotoğrafı görerek "Evet, Sorun Çözüldü" (`closed`) veya "Hayır, Devam Ediyor" (`reported` durumuna geri açma) onayı verir.

## 2. KESİN YASAKLAR (Asla Ekleme!)
- Login, Register, Şifre, JWT, Rol Yetkilendirme EKLEME.
- Ders programı entegrasyonu veya bağlam tabanlı akıllı önceliklendirme EKLEME.
- Cihaz bakım geçmişi/karnesi, önleyici bakım grafikleri, akıllı birim yönlendirme, ürün içi AI/LLM çağrısı veya IoT EKLEME.
- WebSocket EKLEME (canlı güncelleme için 3 saniyede bir polling kullanılacak).
- Docker, Redux, mikroservis veya gereksiz paketler EKLEME.

## 3. Kesin Veri Sözleşmesi (Alan Adları ve Tipler Değiştirilemez)

### QR URL Formatı
```
/report?assetId=M204-PROJ&building=Mühendislik&room=M-204&device=Projeksiyon
```

### Status Değerleri (Birebir aynı string değerler)
| Değer | Anlamı |
|---|---|
| `reported` | Bildirildi |
| `assigned` | Teknisyen Atandı |
| `waiting_part` | Parça Bekleniyor |
| `resolved_pending_approval` | Çözüldü - Onay Bekliyor |
| `closed` | Tamamlandı |

### Ticket Nesnesi (JSON)
```json
{
  "id": "ARZ-101",
  "assetId": "KUT-PRIZ-201",
  "building": "Kütüphane",
  "room": "2. Kat Sessiz Alan",
  "device": "Çalışma Masası Prizi",
  "category": "Elektrik / Priz",
  "description": "4'lü grup prizde elektrik yok",
  "reportPhotoUrl": "/uploads/sample.png",
  "resolutionPhotoUrl": null,
  "resolutionNote": null,
  "status": "reported",
  "affectedCount": 9,
  "createdAt": "2026-11-28T09:15:00Z",
  "updatedAt": "2026-11-28T09:15:00Z"
}
```

## 4. Kesin API Endpoint Sözleşmesi

1. `GET /api/health`
   - 200: `{ "status": "ok" }`

2. `GET /api/tickets/active?assetId={assetId}`
   - `status != 'closed'` olan en güncel kaydı döner.
   - 200: `{ "ticket": Ticket | null }`

3. `GET /api/tickets`
   - Tüm kayıtları döner. Sıralama: Önce `status != 'closed'` olanlar (kendi içinde `affectedCount DESC, createdAt DESC`), sonra `closed` olanlar (`updatedAt DESC`).
   - 200: `{ "tickets": Ticket[] }`

4. `GET /api/tickets/{id}`
   - 200: `{ "ticket": Ticket }` | 404: `{ "detail": "Arıza kaydı bulunamadı" }`

5. `POST /api/tickets`
   - Request: `{ "assetId": string, "building": string, "room": string, "device": string, "category": string, "description": string, "reportPhotoUrl": string | null }`
   - Sunucu Kontrolü (Race-condition koruması): Aynı `assetId` için `status != 'closed'` kayıt varsa yeni kayıt AÇMA; mevcut kaydın `affectedCount`'unu 1 artır ve `200` ile `{ "ticket": Ticket, "duplicatePrevented": true }` dön.
   - Yoksa yeni `ARZ-XXX` id üret, `status="reported"`, `affectedCount=1` yap ve `201` ile `{ "ticket": Ticket, "duplicatePrevented": false }` dön.

6. `POST /api/tickets/{id}/upvote`
   - `status == 'closed'` ise 400 dön (`{ "detail": "Kapanmış arıza desteklenemez" }`).
   - Değilse `affectedCount += 1`, `updatedAt` güncelle ve `200` ile `{ "ticket": Ticket }` dön.

7. `PATCH /api/tickets/{id}/status`
   - Request: `{ "status": "assigned" | "waiting_part" | "resolved_pending_approval", "resolutionPhotoUrl"?: string | null, "resolutionNote"?: string | null }`
   - Kural: Eğer `status == "resolved_pending_approval"` ise `resolutionPhotoUrl` boş/null olamaz (yoksa 400: `{ "detail": "Çözüm fotoğrafı zorunludur" }`).
   - 200: `{ "ticket": Ticket }`

8. `POST /api/tickets/{id}/verify`
   - Request: `{ "approved": boolean, "feedback"?: string | null }`
   - `approved == true`: `status = "closed"`.
   - `approved == false`: `status = "reported"`, `resolutionPhotoUrl = null`, `resolutionNote = null`, eğer `feedback` doluysa `description` sonuna `\n[Tekrar Açıldı]: {feedback}` ekle.
   - 200: `{ "ticket": Ticket }`

9. `POST /api/upload`
   - Multipart `file` alır (`jpg`, `jpeg`, `png`, `webp`; max 5 MB).
   - `backend/uploads/` klasörüne UUID isimle kaydeder.
   - 200: `{ "url": "/uploads/{filename}" }`

10. `POST /api/demo/reset`
    - Veritabanını temizler ve aşağıdaki 4 başlangıç kaydını yükler.
    - ÖNEMLİ: `M204-PROJ` bu seed kayıtları arasında OLMAYACAK (canlı demoda sıfırdan açılacak).
    - 200: `{ "message": "Demo verileri sıfırlandı", "count": 4 }`

## 5. Ortak Örnek Seed Verileri (Mock ve DB Aynı Olmalı)

| id | assetId | building | room | device | category | status | affectedCount |
|---|---|---|---|---|---|---|---|
| `ARZ-101` | `KUT-PRIZ-201` | Kütüphane | 2. Kat Sessiz Alan | Çalışma Masası Prizi | Elektrik / Priz | `reported` | 9 |
| `ARZ-102` | `BBLOK-ASNS-1` | B Blok | Zemin Kat | Asansör #1 | Mekanik / Asansör | `assigned` | 14 |
| `ARZ-103` | `F105-KLIMA` | Fen Edebiyat | F-105 | Klima Ünitesi | Isıtma / Soğutma | `waiting_part` | 4 |
| `ARZ-104` | `YMK-TURNIKE` | Yemekhane | Ana Giriş | Turnike Okuyucu | Donanım / Erişim | `resolved_pending_approval` | 2 |

> `ARZ-104` geçerli bir örnek çözüm görseli ve "Okuyucu sensör temizlendi, test edildi" notu içermeli.
