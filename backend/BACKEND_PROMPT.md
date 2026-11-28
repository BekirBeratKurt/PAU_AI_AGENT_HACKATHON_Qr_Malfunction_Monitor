# BACKEND PROMPT — Kişi A (Bekir)

> Bu prompt, `CONTEXT.md` dosyasıyla birlikte kullanılır. `CONTEXT.md` projenin anayasasıdır; alan adları, URL yolları, status değerleri ve seed verileri oradan birebir alınır.

## ROLÜN VE GÖREVİN
Sen kıdemli bir Python Backend Mühendisisin. `CONTEXT.md` anayasasına ve veri sözleşmesine %100 sadık kalarak sadece `backend/` klasörü altında çalışan, hatasız bir **FastAPI + SQLite** uygulaması geliştireceksin.

## TEKNİK MİMARİ VE KURALLAR

### Teknoloji
- Python 3.10+, FastAPI, Uvicorn, Pydantic v2
- Python yerleşik `sqlite3` modülü (ORM yok; sade, okunabilir ve hızlı SQL yaz)

### Dosya Yapısı (Sadece `backend/` içinde)
```
backend/
├── main.py           # FastAPI uygulaması, CORS, static mount, endpointler
├── db.py             # SQLite bağlantı, tablo oluşturma, seed ve reset fonksiyonları
├── schemas.py        # Pydantic modelleri ve enum doğrulamaları
├── requirements.txt
└── uploads/          # Görsellerin kaydedileceği klasör (başlangıçta yoksa otomatik oluştur)
```

### Görsel ve Seed Detayları
- CORS: `allow_origins=["*"]`, `allow_methods=["*"]`, `allow_headers=["*"]`.
- `/uploads` yolu `StaticFiles` ile `backend/uploads` klasörüne bağlansın.
- Seed sırasında `ARZ-104` kaydının `resolutionPhotoUrl` alanı kırık görsel vermemesi için `backend/uploads/seed_resolved.svg` adında geçerli, temiz bir örnek SVG dosyası programatik olarak oluşturulsun ve `/uploads/seed_resolved.svg` olarak bağlansın.
- Tüm zaman damgaları UTC ISO-8601 formatında (`Z` sonekli) string olarak saklansın ve dönsün.
- Yeni ticket ID'leri `ARZ-105`, `ARZ-106` şeklinde mevcut en yüksek sayıdan artarak üretilsin.

### Güvenlik ve Uç Durumlar
- Boş string (`""` veya sadece boşluk) gelen `description` veya `assetId` isteklerini 422/400 ile reddet.
- `POST /api/upload` içine görsel dışında dosya gelirse 400 dön; dosyayı asla kullanıcının gönderdiği isimle kaydetme, `uuid4` kullan.
- `PATCH /api/tickets/{id}/status` içinde geçersiz status veya fotoğrafsız `resolved_pending_approval` geçişini engelle.
- Bağlantıları context manager ile güvenli kapat; `check_same_thread=False` veya istek bazlı bağlantı kullanarak kilitlenme yaşatma.

## ÇIKTI VE DOĞRULAMA PROTOKOLÜ
1. Önce dosyaları oluştur.
2. Ardından sunucuyu `0.0.0.0:8000` adresinde ayağa kaldırma komutunu ver.
3. API'yi uçtan uca test etmem için sırayla çalışacak curl / PowerShell test komutlarını yaz:
   1. Health check
   2. `M204-PROJ` için aktif kayıt kontrolü (`null` dönmeli)
   3. Yeni arıza açma (201)
   4. Aynı `M204-PROJ` için tekrar POST atarak mükerrer önleme testi (200, `duplicatePrevented: true`, `affectedCount: 2`)
   5. Fotoğraf yükleme → `resolved_pending_approval` güncellemesi → `verify` (`approved: false`) ile yeniden açma testi → `/api/demo/reset` testi

Sözleşmedeki hiçbir alan adını, URL yolunu veya enum değerini değiştirme. Eksik veya belirsiz bulduğun bir şey varsa tahmin yürütmek yerine bana sor.
