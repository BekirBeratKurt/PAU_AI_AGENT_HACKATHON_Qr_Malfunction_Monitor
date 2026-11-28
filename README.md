# Kampüs QR Arıza, Bakım ve Destek Asistanı

Kampüsteki cihazlara yapıştırılan QR kodlar üzerinden **giriş yapmadan** arıza bildirmeyi ve arızanın çözülene kadar takip edilmesini sağlayan mobil sistem.

PAU AI Agent Hackathon projesi.

## Ne Yapar?

- **QR ile sıfır giriş:** QR kod okutulduğunda bina, oda ve cihaz bilgisi otomatik dolar. Login yok.
- **Mükerrer bildirim önleme:** Aynı cihaz için açık bir kayıt varsa yeni form yerine mevcut kaydın durumu ve **"+1 Ben de Etkileniyorum"** butonu gösterilir. Teknisyen listesi etkilenen kişi sayısına göre sıralanır.
- **Kapalı döngü takip:** Teknisyen işi çözdüğünde **çözüm fotoğrafı yüklemek zorundadır**. Bildiren kişi fotoğrafı görüp "Evet, çözüldü" ya da "Hayır, devam ediyor" der. "Hayır" derse kayıt yeniden açılır.
- **Canlı güncelleme:** Uygulama 3 saniyede bir sunucuyu yoklayarak (polling) durumu günceller.

### Arıza Durumları

```
reported → assigned → waiting_part → resolved_pending_approval → closed
Bildirildi  Atandı    Parça Bekl.     Çözüldü - Onay Bekliyor    Tamamlandı
```

## Mimari

| Katman | Teknoloji | Klasör |
|---|---|---|
| Backend | Python 3.10+, FastAPI, SQLite (yerleşik `sqlite3`, ORM yok) | [`backend/`](backend/) |
| Frontend | React Native, Expo (SDK 58), TypeScript | [`frontend/`](frontend/) |

Telefon ve backend aynı yerel ağda haberleşir. Yüklenen fotoğraflar `backend/uploads/` klasöründe saklanır.

## Kurulum

### Gereksinimler

- Python 3.10 veya üstü
- Node.js 18 veya üstü
- Telefonda **Expo Go** uygulaması
- Telefon ve bilgisayar **aynı Wi-Fi ağında**

### 1. Backend

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

- Swagger arayüzü: `http://localhost:8000/docs`
- Sunucu ilk açılışta veritabanını (`backend/tickets.db`) oluşturur ve 4 örnek kayıt yükler.
- Telefonun bağlanacağı adres için bilgisayarın IP'sini bulun: `ipconfig | findstr IPv4`
- Telefonun tarayıcısında `http://<IP>:8000/api/health` adresi `{"status":"ok"}` göstermelidir.

### 2. Frontend

```powershell
cd frontend
npm install
```

`frontend/.env.example` dosyasını `frontend/.env` olarak kopyalayın ve şu satırları ekleyin:

```env
# Fotoğraf yükleme için zorunlu (aşağıdaki Sorun Giderme bölümüne bakın)
EXPO_PUBLIC_USE_RN_FETCH=1

# İsteğe bağlı: arıza açıklaması doğrulaması (Gemini). Boş bırakılırsa özellik devre dışı kalır.
EXPO_PUBLIC_GEMINI_API_KEY=
```

Uygulamayı başlatın ve terminaldeki QR kodu Expo Go ile okutun:

```powershell
npx expo start -c
```

### 3. Uygulamayı Backend'e Bağlama

Uygulama varsayılan olarak **mock modda** (çevrimdışı demo) açılır. Gerçek backend'e bağlanmak için:

1. Uygulamada **Backend Bağlantı Ayarı** penceresini açın.
2. **Mock Mod**'u kapatın.
3. URL olarak `http://<bilgisayarın IP'si>:8000` girin, bağlantıyı test edin ve kaydedin.

## Demo Akışı

1. Demo öncesi verileri sıfırlayın: `POST /api/demo/reset` (Swagger'dan ya da aşağıdaki test scriptiyle).
2. `M204-PROJ` (Mühendislik, M-204, Projeksiyon) QR'ını okutup fotoğraflı arıza bildirin. Bu cihaz örnek veride bulunmaz, canlı demoda sıfırdan açılır.
3. Aynı QR'ı ikinci bir telefonla okutun. Form yerine mevcut kayıt ve "+1" butonu görünür.
4. Teknisyen ekranında kaydı "Atandı" yapın, ardından çözüm fotoğrafı yükleyip "Çözüldü" durumuna getirin.
5. Bildiren kişi fotoğrafı görüp onaylar (kayıt kapanır) ya da reddeder (kayıt yeniden açılır).

### Örnek Veriler

| id | Cihaz | Konum | Durum | Etkilenen |
|---|---|---|---|---|
| ARZ-101 | Çalışma Masası Prizi | Kütüphane, 2. Kat Sessiz Alan | Bildirildi | 9 |
| ARZ-102 | Asansör #1 | B Blok, Zemin Kat | Atandı | 14 |
| ARZ-103 | Klima Ünitesi | Fen Edebiyat, F-105 | Parça Bekleniyor | 4 |
| ARZ-104 | Turnike Okuyucu | Yemekhane, Ana Giriş | Onay Bekliyor | 2 |

Örnek verileri değiştirmek için [`backend/db.py`](backend/db.py) dosyasının başındaki `SEED_TICKETS` listesini düzenleyin.

## API

Tüm yanıtlar JSON'dur. Hatalarda `{ "detail": "<Türkçe mesaj>" }` döner.

| Metot | Yol | Açıklama |
|---|---|---|
| GET | `/api/health` | Sağlık kontrolü |
| GET | `/api/tickets` | Tüm kayıtlar. Önce açıklar (etkilenen sayısına göre), sonra kapananlar |
| GET | `/api/tickets/active?assetId=` | Cihazın açık kaydı ya da `null` |
| GET | `/api/tickets/{id}` | Tek kayıt (yoksa 404) |
| POST | `/api/tickets` | Yeni arıza. Açık kayıt varsa yenisini açmaz, sayacı artırır (`duplicatePrevented: true`) |
| POST | `/api/tickets/{id}/upvote` | "+1 Ben de Etkileniyorum" (kapanmış kayıtta 400) |
| PATCH | `/api/tickets/{id}/status` | Teknisyen durum güncellemesi. "Çözüldü" için fotoğraf zorunlu |
| POST | `/api/tickets/{id}/verify` | Bildiren onayı: kapat ya da yeniden aç |
| POST | `/api/upload` | Fotoğraf yükleme (jpg, jpeg, png, webp; en fazla 5 MB) |
| POST | `/api/demo/reset` | Veritabanını örnek verilere sıfırlar |

Ayrıntılı veri sözleşmesi: [`CONTEXT.md`](CONTEXT.md). Geliştirme aşamaları: [`backend/BackendPlan.md`](backend/BackendPlan.md).

## Test

Backend için PowerShell test scripti bulunur. Sunucu çalışırken, `backend` klasöründe:

```powershell
. .\test_api.ps1
Test-Faz6      # uçtan uca akış: beklenen ve gerçek sonucu tablo hâlinde gösterir
```

`Test-Faz1` … `Test-Faz5` fonksiyonları her geliştirme aşamasını ayrı ayrı test eder.

## Sorun Giderme

| Sorun | Çözüm |
|---|---|
| `running scripts is disabled on this system` (venv, npx) | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` ya da `npx` yerine `npx.cmd` kullanın |
| Telefon backend'e erişemiyor | Windows güvenlik duvarında 8000 portuna izin verin. Kampüs Wi-Fi'ı cihazları izole ediyorsa telefonu hotspot yapıp bilgisayarı ona bağlayın |
| Fotoğraf yüklerken `Unsupported FormDataPart implementation` | Expo SDK 58'in yeni `fetch`'i React Native'in `{ uri, name, type }` dosya biçimini desteklemiyor. `frontend/.env` dosyasına `EXPO_PUBLIC_USE_RN_FETCH=1` ekleyip `npx expo start -c` ile yeniden başlatın |
| `.env` değişikliği etkisiz | Expo değişkenleri derleme sırasında okunur. `npx expo start -c` ile önbelleği temizleyerek yeniden başlatın |
| Örnek kayıttaki görsel eski/bozuk | `POST /api/demo/reset` ile verileri sıfırlayın |

## Ekip

- **Bekir:** Backend
- **Bartu:** Frontend
