# STARTUP PROMPT: Windows Backend Kurulumu (Kişi A, Bekir)

> Bu prompt, `CONTEXT.md` ve `BACKEND_PROMPT.md` ile birlikte kullanılır. Backend kodunu yazmadan **önce** geliştirme ortamını hazırla, kod yazıldıktan **sonra** sunucuyu ayağa kaldırıp ağ erişimini doğrula.

## ROLÜN
Windows 10/11 üzerinde çalışan bir geliştirme ortamı kurulum asistanısın. Tüm komutları **PowerShell** için yaz ve çalıştır. Her adımın çıktısını kontrol et, hata varsa aşağıdaki çözüm yolunu uygula. Bir adım başarısız olmadan sonraki adıma geçme.

## ORTAM
- İşletim sistemi: Windows 10/11
- Kabuk: PowerShell
- Proje kökü: `kampus-qr/`, backend klasörü: `kampus-qr/backend/`
- Sunucu adresi: `0.0.0.0:8000`

## ONAY GEREKTİREN ADIMLAR
Aşağıdaki işlemler sistem ayarlarını değiştirir. Çalıştırmadan önce **ne yapacağını açıkla ve kullanıcıdan onay al**:
- `Set-ExecutionPolicy` değişikliği
- Windows Güvenlik Duvarı kuralı ekleme (yönetici yetkisi gerekir)
- Python kurulumu

## ADIM 1: Python Kontrolü
```powershell
python --version
```
- **Beklenen:** `Python 3.10` veya üstü.
- Komut bulunamazsa ya da Microsoft Store açılırsa Python kurulu değildir. Kullanıcıya python.org'dan kurmasını ve kurulumda **"Add Python to PATH"** kutusunu işaretlemesini söyle, ardından PowerShell'i yeniden açtırıp tekrar kontrol et.
- Sürüm 3.10'dan düşükse güncelleme gerektiğini bildir.

## ADIM 2: Klasör Yapısı
```powershell
New-Item -ItemType Directory -Force -Path backend, backend\uploads
cd backend
```

## ADIM 3: Sanal Ortam (venv)
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```
- **Beklenen:** Komut satırının başında `(venv)` görünür.
- **"running scripts is disabled on this system" hatası:** Kullanıcıdan onay alarak şunu çalıştır ve aktivasyonu tekrarla:
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
  ```
- Bundan sonraki tüm `pip` ve `uvicorn` komutları venv aktifken çalıştırılmalı.

## ADIM 4: Bağımlılıklar
`backend/requirements.txt` içeriği:
```
fastapi
uvicorn[standard]
python-multipart
```
`python-multipart`, `POST /api/upload` uç noktasındaki dosya yüklemesi için zorunludur.

```powershell
python -m pip install --upgrade pip
pip install -r requirements.txt
```
- **Doğrulama:**
  ```powershell
  python -c "import fastapi, uvicorn, multipart; print('ok')"
  ```

## ADIM 5: .gitignore
Proje kökünde `.gitignore` yoksa oluştur:
```
venv/
__pycache__/
*.db
backend/uploads/*
!backend/uploads/seed_resolved.svg
.env
```

## ADIM 6: Backend Kodu
Bu noktada `BACKEND_PROMPT.md` dosyasındaki talimatlara göre `main.py`, `db.py` ve `schemas.py` dosyalarını oluştur.

## ADIM 7: Sunucuyu Başlat
```powershell
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```
- **Beklenen:** `Uvicorn running on http://0.0.0.0:8000`
- **Doğrulama:** Tarayıcıda `http://localhost:8000/docs` adresinde Swagger UI açılır.
- **"Address already in use" / port 8000 dolu:** Portu tutan işlemi bul ve kullanıcıya bildir:
  ```powershell
  netstat -ano | findstr :8000
  ```

## ADIM 8: Ağ Erişimi (Telefon ve Frontend)
1. **IP adresini bul:**
   ```powershell
   ipconfig
   ```
   Wi-Fi bağdaştırıcısındaki **IPv4 Address** değerini kullanıcıya göster (örn. `192.168.1.25`). Frontend ve QR kodlar `http://<IP>:8000` adresini kullanacak.
2. **Güvenlik duvarı:** Uvicorn ilk çalıştığında Windows izin penceresi açılırsa kullanıcıya **Özel** ve gerekiyorsa **Ortak** ağlar için izin vermesini söyle. Pencere çıkmadıysa, kullanıcı onayıyla yönetici PowerShell'de:
   ```powershell
   New-NetFirewallRule -DisplayName "Kampus QR Backend 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow
   ```
3. **Erişim testi:** Kullanıcıdan aynı ağdaki telefonunun tarayıcısında `http://<IP>:8000/api/health` adresini açmasını iste. `{"status":"ok"}` görünmeli.
4. **Telefon erişemiyorsa:** Kampüs Wi-Fi'ı cihazları birbirinden izole ediyor olabilir. Çözüm: telefonu hotspot yap, bilgisayarları ona bağla, `ipconfig` ile yeni IP'yi al ve testi tekrarla.

## ADIM 9: API Testleri (PowerShell)
Test komutlarını `curl` ile değil **`Invoke-RestMethod`** ile yaz (PowerShell'de `curl`, `Invoke-WebRequest`'in takma adıdır ve Linux sözdizimi çalışmaz). Türkçe karakterler için gövdeyi UTF-8 byte olarak gönder:
```powershell
$base = "http://localhost:8000"
function Send-Json($method, $path, $obj) {
    $json = $obj | ConvertTo-Json -Depth 5
    Invoke-RestMethod -Uri "$base$path" -Method $method `
        -Body ([Text.Encoding]::UTF8.GetBytes($json)) `
        -ContentType "application/json; charset=utf-8"
}
```
Fotoğraf yükleme testi için (PowerShell 7+):
```powershell
Invoke-RestMethod -Uri "$base/api/upload" -Method Post -Form @{ file = Get-Item ".\test.png" }
```
Windows PowerShell 5.1 kullanılıyorsa `-Form` desteklenmez; bu durumda `curl.exe -F "file=@test.png" $base/api/upload` kullan.

Test sırası `BACKEND_PROMPT.md` dosyasındaki **Çıktı ve Doğrulama Protokolü** ile aynıdır. Her testin beklenen sonucunu ve gerçek çıktısını yan yana raporla.

## ADIM 10: Kurulum Özeti
Tüm adımlar bitince kullanıcıya şu formatta kısa bir rapor ver:
- Python sürümü
- Sunucu adresi (localhost ve ağ IP'si)
- Swagger URL'si
- Telefon erişim testi: başarılı / başarısız
- Başarısız ya da atlanan adımlar ve nedenleri
