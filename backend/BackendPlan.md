# BACKEND PLANI — Kişi A (Bekir)

> Kaynaklar: `CONTEXT.md` (anayasa), `backend/BACKEND_PROMPT.md`, `backend/STARTUP.md`.
> Alan adları, URL yolları, status değerleri ve seed verileri **birebir** `CONTEXT.md`'den alınır. Bu plan kapsam eklemez.

## Genel Kurallar
- Sadece `backend/` klasöründe çalışılır. `frontend/` klasörüne **dokunulmaz**. Tek istisna: `STARTUP.md` Adım 5 gereği proje kökündeki `.gitignore`.
- Teknoloji: Python 3.10+, FastAPI, Uvicorn, Pydantic v2, yerleşik `sqlite3` (ORM yok).
- Dosyalar: `main.py`, `db.py`, `schemas.py`, `requirements.txt`, `uploads/`, `test_api.ps1` (onaylı ek).
- Yasaklar (`CONTEXT.md` §2): login/JWT/rol yok, WebSocket yok, AI/LLM çağrısı yok, Docker/ek paket yok.
- Testler PowerShell `Invoke-RestMethod` + `Send-Json` yardımcı fonksiyonu ile yapılır (`STARTUP.md` Adım 9). Upload testi PS 5.1'de `curl.exe -F` ile yapılır.
- Bir faz testleri geçmeden sonraki faza geçilmez.

## Bağımlılık Özeti (Bartu'yu beklemem gereken yerler)
API sözleşmesi `CONTEXT.md`'de sabit ve frontend aynı seed verisiyle mock çalışıyor. Bu yüzden **Faz 0–6 tamamen bağımsızdır**, Bartu'yu beklemeden yapılır ve Swagger/PowerShell ile test edilir.
Sadece **Faz 7 (Entegrasyon)** frontend'in hazır olmasını gerektirir.

| Faz | Konu | Bartu'ya bağımlı mı? | Durum |
|---|---|---|---|
| 0 | Ortam kurulumu | Hayır | ✅ Tamamlandı |
| 1 | İskelet, DB, seed, health, reset | Hayır | ✅ Tamamlandı |
| 2 | Okuma endpointleri | Hayır | ✅ Tamamlandı |
| 3 | Arıza açma, mükerrer önleme, +1 | Hayır | ✅ Tamamlandı |
| 4 | Fotoğraf yükleme | Hayır | ✅ Tamamlandı |
| 5 | Kapalı döngü: status + verify | Hayır | ✅ Tamamlandı |
| 6 | Uçtan uca test + ağ erişimi | Hayır (telefon testi tek başıma) | ✅ Tamamlandı (9/9, telefon erişimi OK) |
| 7 | Frontend entegrasyonu ve demo provası | **Evet** | ✅ Tamamlandı (seed PNG, 422 metin, RN fetch) |

---

## Faz 0 — Ortam Kurulumu (`STARTUP.md` Adım 1–5)
**Yapılacaklar**
1. `python --version` → 3.10+ olmalı.
2. `backend/uploads/` klasörü.
3. `backend/venv` sanal ortamı ve aktivasyon.
4. `requirements.txt`: `fastapi`, `uvicorn[standard]`, `python-multipart` → `pip install -r requirements.txt`.
5. Kökte `.gitignore` (yoksa): `venv/`, `__pycache__/`, `*.db`, `backend/uploads/*`, `!backend/uploads/seed_resolved.svg`, `.env`.

**Onay gerektirenler:** `Set-ExecutionPolicy`, güvenlik duvarı kuralı, Python kurulumu.

**Test:** `python -c "import fastapi, uvicorn, multipart; print('ok')"` → `ok`

---

## Faz 1 — İskelet, Veritabanı, Seed, Health, Reset
**Yapılacaklar**
- `schemas.py`: Status enum'u (`reported`, `assigned`, `waiting_part`, `resolved_pending_approval`, `closed`), Ticket modeli ve istek modelleri.
- `db.py`:
  - İstek bazlı bağlantı + context manager (`check_same_thread=False`), `row_factory` ile dict dönüşümü.
  - `tickets` tablosu (Ticket nesnesindeki 14 alan, birebir aynı isimlerle).
  - `seed_resolved.svg` dosyasını programatik oluşturma.
  - `reset_and_seed()`: tabloyu temizler, 4 seed kaydını yükler (`ARZ-101`…`ARZ-104`). `M204-PROJ` seed'de **yok**. `ARZ-104`: `resolutionPhotoUrl="/uploads/seed_resolved.svg"`, `resolutionNote="Okuyucu sensör temizlendi, test edildi"`.
  - Uygulama ilk açıldığında tablo boşsa seed yüklenir.
  - UTC ISO-8601 `Z` sonekli zaman yardımcı fonksiyonu.
- `main.py`: FastAPI app, CORS (`*`), `/uploads` StaticFiles mount, `GET /api/health`, `POST /api/demo/reset`.

**Test**
- `uvicorn main:app --host 0.0.0.0 --port 8000 --reload` → `http://localhost:8000/docs` açılır.
- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/demo/reset` → `{ "message": "Demo verileri sıfırlandı", "count": 4 }`
- Tarayıcıda `http://localhost:8000/uploads/seed_resolved.svg` görsel olarak açılır.

---

## Faz 2 — Okuma Endpointleri
**Yapılacaklar**
- `GET /api/tickets` → `{ "tickets": [...] }`. Sıralama: önce `status != 'closed'` (`affectedCount DESC, createdAt DESC`), sonra `closed` (`updatedAt DESC`).
- `GET /api/tickets/{id}` → `{ "ticket": ... }` / 404 `{ "detail": "Arıza kaydı bulunamadı" }`.
- `GET /api/tickets/active?assetId=...` → `status != 'closed'` olan en güncel kayıt veya `{ "ticket": null }`.
- Not: `/api/tickets/active` rotası `/api/tickets/{id}` rotasından **önce** tanımlanmalı (yoksa `active` bir id sanılır).

**Test**
- `GET /api/tickets` → 4 kayıt, sıra: `ARZ-102 (14)`, `ARZ-101 (9)`, `ARZ-103 (4)`, `ARZ-104 (2)`.
- `GET /api/tickets/ARZ-101` → 200; `GET /api/tickets/ARZ-999` → 404 + doğru mesaj.
- `GET /api/tickets/active?assetId=KUT-PRIZ-201` → `ARZ-101`.
- `GET /api/tickets/active?assetId=M204-PROJ` → `{ "ticket": null }`.

---

## Faz 3 — Arıza Açma, Mükerrer Önleme, +1
**Yapılacaklar**
- `POST /api/tickets`:
  - Boş / sadece boşluk `assetId` veya `description` → 422.
  - Aynı `assetId` için aktif kayıt varsa: yeni kayıt açma, `affectedCount += 1`, `updatedAt` güncelle → 200 `{ ticket, duplicatePrevented: true }`.
  - Yoksa: mevcut en yüksek numaradan artan id (`ARZ-105`…), `status="reported"`, `affectedCount=1` → 201 `{ ticket, duplicatePrevented: false }`.
  - Kontrol + yazma tek transaction içinde (race-condition koruması).
- `POST /api/tickets/{id}/upvote`: `closed` ise 400 `{ "detail": "Kapanmış arıza desteklenemez" }`, değilse `affectedCount += 1` → 200.

**Test**
- `POST` `M204-PROJ` → 201, `id="ARZ-105"`, `affectedCount=1`, `duplicatePrevented=false`.
- Aynı `POST` tekrar → 200, `duplicatePrevented=true`, `affectedCount=2`, yine `ARZ-105`.
- `description: "   "` ile `POST` → 422.
- `POST /api/tickets/ARZ-101/upvote` → `affectedCount=10`.

---

## Faz 4 — Fotoğraf Yükleme
**Yapılacaklar**
- `POST /api/upload` (multipart `file`):
  - Sadece `jpg`, `jpeg`, `png`, `webp`; aksi halde 400.
  - Maks. 5 MB; aşarsa 400.
  - `uuid4` isimle `backend/uploads/` içine kaydet (kullanıcı dosya adı asla kullanılmaz).
  - 200 `{ "url": "/uploads/{filename}" }`.

**Test**
- `curl.exe -F "file=@test.png" http://localhost:8000/api/upload` → `url` döner, tarayıcıda açılır.
- `.txt` dosyası yükleme → 400.

---

## Faz 5 — Kapalı Döngü: Status ve Verify
**Yapılacaklar**
- `PATCH /api/tickets/{id}/status`:
  - Sadece `assigned`, `waiting_part`, `resolved_pending_approval` kabul edilir; diğerleri → 422.
  - `resolved_pending_approval` + boş/null `resolutionPhotoUrl` → 400 `{ "detail": "Çözüm fotoğrafı zorunludur" }`.
  - `resolutionPhotoUrl` / `resolutionNote` gönderildiyse kaydedilir, `updatedAt` güncellenir.
- `POST /api/tickets/{id}/verify`:
  - `approved=true` → `status="closed"`.
  - `approved=false` → `status="reported"`, `resolutionPhotoUrl=null`, `resolutionNote=null`, `feedback` doluysa `description += "\n[Tekrar Açıldı]: {feedback}"`.

**Test**
- `PATCH ARZ-105` `{status:"assigned"}` → 200.
- `PATCH ARZ-105` `{status:"resolved_pending_approval"}` (fotoğrafsız) → 400.
- `PATCH ARZ-105` `{status:"closed"}` → 422.
- Faz 4'teki `url` ile `resolved_pending_approval` → 200.
- `verify` `{approved:false, feedback:"Hala görüntü yok"}` → `status="reported"`, foto/not `null`, açıklamada `[Tekrar Açıldı]` satırı.
- `ARZ-104` için `verify` `{approved:true}` → `closed`; ardından `GET /api/tickets` listede en sona düşer; `upvote` → 400.

---

## Faz 6 — Uçtan Uca Test ve Ağ Erişimi (`BACKEND_PROMPT.md` protokolü + `STARTUP.md` Adım 7–10)
**Yapılacaklar**
1. `POST /api/demo/reset` ile temiz başlangıç, ardından `BACKEND_PROMPT.md` sırasıyla tüm akış:
   health → `M204-PROJ` aktif (`null`) → yeni arıza (201) → tekrar POST (`duplicatePrevented: true`, `affectedCount: 2`) → upload → `resolved_pending_approval` → `verify(false)` → `demo/reset`.
   Her adım için beklenen / gerçek çıktı yan yana raporlanır.
2. `ipconfig` ile Wi-Fi IPv4 adresi bulunur.
3. Güvenlik duvarı izni (gerekirse, onayla).
4. Telefondan `http://<IP>:8000/api/health` → `{"status":"ok"}`. Erişilemezse hotspot çözümü.
5. Kurulum özeti raporu (Python sürümü, adresler, Swagger URL'si, telefon testi sonucu).

**Çıktı:** Bartu'ya iletilecek tek bilgi → backend adresi `http://<IP>:8000`.

---

## Faz 7 — Frontend Entegrasyonu ve Demo Provası ⏳ (Bartu'yu bekler)
**Ön koşul:** Bartu'nun frontend'i mock yerine gerçek API'ye bağlamaya hazır olması.

**Yapılacaklar** (frontend koduna dokunmadan, sadece backend tarafında)
- Frontend'den gelen isteklerde CORS / alan adı / tip uyuşmazlığı varsa backend tarafında düzelt (sözleşmeye uygun olan taraf esas alınır, sözleşme değişmez).
- 3 saniyelik polling altında sunucu ve SQLite kilitlenme yaşamıyor mu kontrol et.
- Telefondan QR URL'si ile (`/report?assetId=M204-PROJ&...`) tam demo akışı:
  1. Yeni bildirim → 2. İkinci telefondan `+1` → 3. Teknisyen listesinde sıralama
  4. Çözüm fotoğrafı ile `resolved_pending_approval` → 5. Bildiren onaylar/reddeder.
- Demo öncesi `POST /api/demo/reset`.

---

## Onaylanan Kararlar
Sözleşmede tanımlı olmayan konular için Bekir'in onayladığı kararlar:

1. **Seed eksik alanları:** `ARZ-101` için `CONTEXT.md` örneğindeki açıklama, diğerleri için kısa Türkçe açıklamalar; `reportPhotoUrl=null`; zamanlar 28.11.2026 sabah saatleri (sıralamayı bozmayacak şekilde). Seed verileri `db.py` dosyasının en üstünde tek bir `SEED_TICKETS` listesi olarak tutulur, kolayca değiştirilebilir.
2. **404:** `upvote`, `status`, `verify` endpointleri de bulunamayan id için 404 `{ "detail": "Arıza kaydı bulunamadı" }` döner.
3. **Durum geçiş kısıtı eklenmez:** Sözleşmedeki kurallar dışında (fotoğraf zorunluluğu, kapalı kayda upvote yasağı) ek geçiş kontrolü yapılmaz.
4. **Test komutları:** Her fazın testleri `backend/test_api.ps1` dosyasına eklenir **ve** faz bittiğinde chatte kopyalanabilir şekilde verilir; testleri Bekir kendisi çalıştırır.
5. **Git:** `frontend/blank.txt` silinmesine dokunulmaz.
6. **Seed görseli PNG (merge sonrası):** React Native `<Image>` SVG gösteremediği için (`CONTEXT.md` güncellemesi) seed görseli `seed_resolved.png` olarak ek paket olmadan (`zlib` + `struct`) üretilir; `.gitignore` istisnası buna göre güncellendi.
7. **422 yanıtları düz metin (merge sonrası):** Frontend `detail` alanını string olarak gösterdiği için doğrulama hataları liste yerine Türkçe tek bir metin döner (örn. `"description boş bırakılamaz"`, `"Geçersiz durum değeri"`).
