# Backend API test komutlari (BackendPlan.md fazlarina gore)
# Kullanim: backend klasorunde, venv aktifken ve sunucu calisirken:
#   . .\test_api.ps1      (fonksiyonlari yukler)
#   Test-Faz1             (veya ilgili faz)

$base = "http://localhost:8000"

# Istek atar; HTTP kodunu ve UTF-8 olarak cozulmus JSON govdesini yazdirir.
# Hata kodlarinda (400/404/422) da govdeyi gosterir. Govdeyi nesne olarak dondurur.
function Invoke-Api($method, $path, $obj = $null) {
    $params = @{ Uri = "$base$path"; Method = $method; UseBasicParsing = $true }
    if ($null -ne $obj) {
        $json = $obj | ConvertTo-Json -Depth 5
        $params.Body = [Text.Encoding]::UTF8.GetBytes($json)
        $params.ContentType = "application/json; charset=utf-8"
    }
    try {
        $r = Invoke-WebRequest @params
        $code = [int]$r.StatusCode
        $text = [Text.Encoding]::UTF8.GetString($r.RawContentStream.ToArray())
    } catch {
        $resp = $_.Exception.Response
        if ($null -eq $resp) { throw }
        $code = [int]$resp.StatusCode
        $stream = $resp.GetResponseStream()
        if ($stream.CanSeek) { $stream.Position = 0 }
        $reader = New-Object IO.StreamReader($stream, [Text.Encoding]::UTF8)
        $text = $reader.ReadToEnd()
    }
    $global:LastHttp = $code
    Write-Host "HTTP $code" -ForegroundColor Yellow
    $body = $text | ConvertFrom-Json
    $body | ConvertTo-Json -Depth 5 | Write-Host
    return $body
}

# STARTUP.md'deki isimle uyumluluk icin
function Send-Json($method, $path, $obj) { Invoke-Api $method $path $obj }

# ---------------- Faz 0: Ortam ----------------
function Test-Faz0 {
    python --version
    python -c "import fastapi, uvicorn, multipart; print('ok')"
}

# ---------------- Faz 1: Iskelet, DB, seed, health, reset ----------------
function Test-Faz1 {
    Write-Host "`n[1] Health -> beklenen: HTTP 200, status = ok" -ForegroundColor Cyan
    Invoke-Api GET "/api/health" | Out-Null

    Write-Host "`n[2] Demo reset -> beklenen: HTTP 200, count = 4" -ForegroundColor Cyan
    Invoke-Api POST "/api/demo/reset" | Out-Null

    Write-Host "`n[3] Seed SVG -> beklenen: 200" -ForegroundColor Cyan
    (Invoke-WebRequest "$base/uploads/seed_resolved.svg" -UseBasicParsing).StatusCode
}

# ---------------- Faz 2: Okuma endpointleri ----------------
function Test-Faz2 {
    Write-Host "`n[0] Temiz baslangic icin reset" -ForegroundColor DarkGray
    Invoke-Api POST "/api/demo/reset" | Out-Null

    Write-Host "`n[1] Tum liste -> beklenen sira: ARZ-102(14), ARZ-101(9), ARZ-103(4), ARZ-104(2)" -ForegroundColor Cyan
    $list = Invoke-Api GET "/api/tickets"
    Write-Host ("SIRA: " + (($list.tickets | ForEach-Object { "$($_.id)($($_.affectedCount))" }) -join ", ")) -ForegroundColor Green

    Write-Host "`n[2] Tek kayit ARZ-101 -> beklenen: HTTP 200" -ForegroundColor Cyan
    Invoke-Api GET "/api/tickets/ARZ-101" | Out-Null

    Write-Host "`n[3] Olmayan kayit ARZ-999 -> beklenen: HTTP 404, 'Ariza kaydi bulunamadi'" -ForegroundColor Cyan
    Invoke-Api GET "/api/tickets/ARZ-999" | Out-Null

    Write-Host "`n[4] Aktif kayit KUT-PRIZ-201 -> beklenen: ARZ-101" -ForegroundColor Cyan
    Invoke-Api GET "/api/tickets/active?assetId=KUT-PRIZ-201" | Out-Null

    Write-Host "`n[5] Aktif kayit M204-PROJ -> beklenen: ticket = null" -ForegroundColor Cyan
    Invoke-Api GET "/api/tickets/active?assetId=M204-PROJ" | Out-Null
}

# ---------------- Faz 3: Ariza acma, mukerrer onleme, +1 ----------------
# Not: Bu dosya ASCII tutuldugu icin govdelerde Turkce karakter yok
# (PowerShell 5.1 BOM'suz .ps1 dosyalarindaki Turkce karakterleri bozar).
$m204 = @{
    assetId        = "M204-PROJ"
    building       = "Muhendislik"
    room           = "M-204"
    device         = "Projeksiyon"
    category       = "Goruntu / Projeksiyon"
    description    = "Projeksiyon goruntu vermiyor"
    reportPhotoUrl = $null
}

function Test-Faz3 {
    Write-Host "`n[0] Temiz baslangic icin reset" -ForegroundColor DarkGray
    Invoke-Api POST "/api/demo/reset" | Out-Null

    Write-Host "`n[1] Yeni ariza M204-PROJ -> beklenen: HTTP 201, id=ARZ-105, affectedCount=1, duplicatePrevented=false" -ForegroundColor Cyan
    Invoke-Api POST "/api/tickets" $m204 | Out-Null

    Write-Host "`n[2] Ayni M204-PROJ tekrar -> beklenen: HTTP 200, id=ARZ-105, affectedCount=2, duplicatePrevented=true" -ForegroundColor Cyan
    Invoke-Api POST "/api/tickets" $m204 | Out-Null

    Write-Host "`n[3] Bos description -> beklenen: HTTP 422" -ForegroundColor Cyan
    $bad = $m204.Clone(); $bad.description = "   "
    Invoke-Api POST "/api/tickets" $bad | Out-Null

    Write-Host "`n[4] Bos assetId -> beklenen: HTTP 422" -ForegroundColor Cyan
    $bad = $m204.Clone(); $bad.assetId = ""
    Invoke-Api POST "/api/tickets" $bad | Out-Null

    Write-Host "`n[5] ARZ-101 upvote -> beklenen: HTTP 200, affectedCount=10" -ForegroundColor Cyan
    Invoke-Api POST "/api/tickets/ARZ-101/upvote" | Out-Null

    Write-Host "`n[6] Olmayan kayda upvote -> beklenen: HTTP 404" -ForegroundColor Cyan
    Invoke-Api POST "/api/tickets/ARZ-999/upvote" | Out-Null

    Write-Host "`n[7] Liste sirasi -> beklenen: ARZ-102(14), ARZ-101(10), ARZ-103(4), ARZ-105(2), ARZ-104(2)" -ForegroundColor Cyan
    $list = Invoke-Api GET "/api/tickets" 6>$null
    Write-Host ("SIRA: " + (($list.tickets | ForEach-Object { "$($_.id)($($_.affectedCount))" }) -join ", ")) -ForegroundColor Green
}

# ---------------- Faz 4: Fotograf yukleme ----------------
# PowerShell 5.1'de -Form olmadigi icin multipart istek .NET HttpClient ile atilir.
Add-Type -AssemblyName System.Net.Http

function Invoke-Upload($filePath) {
    $client = New-Object System.Net.Http.HttpClient
    $content = New-Object System.Net.Http.MultipartFormDataContent
    $bytes = [IO.File]::ReadAllBytes($filePath)
    $fileContent = New-Object System.Net.Http.ByteArrayContent(, $bytes)
    $content.Add($fileContent, "file", [IO.Path]::GetFileName($filePath))
    $resp = $client.PostAsync("$base/api/upload", $content).Result
    $text = [Text.Encoding]::UTF8.GetString($resp.Content.ReadAsByteArrayAsync().Result)
    $client.Dispose()
    $global:LastHttp = [int]$resp.StatusCode
    Write-Host "HTTP $([int]$resp.StatusCode)" -ForegroundColor Yellow
    $body = $text | ConvertFrom-Json
    $body | ConvertTo-Json -Depth 5 | Write-Host
    return $body
}

$tmp = [IO.Path]::GetTempPath()
$testPng = Join-Path $tmp "qr_test.png"

# Test dosyalarini gecici klasorde olusturur (1x1 PNG, txt, sahte png, 6 MB png)
function New-TestFiles {
    $png = [Convert]::FromBase64String("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
    [IO.File]::WriteAllBytes($testPng, $png)
    [IO.File]::WriteAllText((Join-Path $tmp "qr_test.txt"), "bu bir metin dosyasi")
    [IO.File]::WriteAllText((Join-Path $tmp "qr_fake.png"), "aslinda png degil")
    $big = New-Object byte[] (6MB)
    [Array]::Copy($png, $big, $png.Length)
    [IO.File]::WriteAllBytes((Join-Path $tmp "qr_big.png"), $big)
}

function Test-Faz4 {
    New-TestFiles

    Write-Host "`n[1] Gecerli PNG -> beklenen: HTTP 200, url=/uploads/<uuid>.png" -ForegroundColor Cyan
    $r = Invoke-Upload $testPng
    if ($r.url) {
        Write-Host "`n[2] Yuklenen dosya erisilebilir mi -> beklenen: 200" -ForegroundColor Cyan
        (Invoke-WebRequest "$base$($r.url)" -UseBasicParsing).StatusCode
    }

    Write-Host "`n[3] .txt dosyasi -> beklenen: HTTP 400" -ForegroundColor Cyan
    Invoke-Upload (Join-Path $tmp "qr_test.txt") | Out-Null

    Write-Host "`n[4] Uzantisi .png ama icerigi metin -> beklenen: HTTP 400" -ForegroundColor Cyan
    Invoke-Upload (Join-Path $tmp "qr_fake.png") | Out-Null

    Write-Host "`n[5] 6 MB dosya -> beklenen: HTTP 400 (en fazla 5 MB)" -ForegroundColor Cyan
    Invoke-Upload (Join-Path $tmp "qr_big.png") | Out-Null
}

# ---------------- Faz 5: Kapali dongu - status ve verify ----------------
function Test-Faz5 {
    New-TestFiles
    Write-Host "`n[0] Reset + M204-PROJ icin ARZ-105 acilir" -ForegroundColor DarkGray
    Invoke-Api POST "/api/demo/reset" 6>$null | Out-Null
    Invoke-Api POST "/api/tickets" $m204 6>$null | Out-Null

    Write-Host "`n[1] ARZ-105 -> assigned -> beklenen: HTTP 200, status=assigned" -ForegroundColor Cyan
    Invoke-Api PATCH "/api/tickets/ARZ-105/status" @{ status = "assigned" } | Out-Null

    Write-Host "`n[2] Fotografsiz resolved_pending_approval -> beklenen: HTTP 400, 'Cozum fotografi zorunludur'" -ForegroundColor Cyan
    Invoke-Api PATCH "/api/tickets/ARZ-105/status" @{ status = "resolved_pending_approval" } | Out-Null

    Write-Host "`n[3] Bosluk fotografli resolved_pending_approval -> beklenen: HTTP 400" -ForegroundColor Cyan
    Invoke-Api PATCH "/api/tickets/ARZ-105/status" @{ status = "resolved_pending_approval"; resolutionPhotoUrl = "  " } | Out-Null

    Write-Host "`n[4] Gecersiz status 'closed' -> beklenen: HTTP 422" -ForegroundColor Cyan
    Invoke-Api PATCH "/api/tickets/ARZ-105/status" @{ status = "closed" } | Out-Null

    Write-Host "`n[5] Olmayan kayit ARZ-999 status -> beklenen: HTTP 404" -ForegroundColor Cyan
    Invoke-Api PATCH "/api/tickets/ARZ-999/status" @{ status = "assigned" } | Out-Null

    Write-Host "`n[6] Fotograf yukle + resolved_pending_approval -> beklenen: HTTP 200, resolutionPhotoUrl ve resolutionNote dolu" -ForegroundColor Cyan
    $up = Invoke-Upload $testPng 6>$null
    Invoke-Api PATCH "/api/tickets/ARZ-105/status" @{
        status = "resolved_pending_approval"; resolutionPhotoUrl = $up.url; resolutionNote = "Kablo degistirildi"
    } | Out-Null

    Write-Host "`n[7] verify approved=false -> beklenen: status=reported, foto/not null, description sonunda [Tekrar Acildi]: Hala goruntu yok" -ForegroundColor Cyan
    Invoke-Api POST "/api/tickets/ARZ-105/verify" @{ approved = $false; feedback = "Hala goruntu yok" } | Out-Null

    Write-Host "`n[8] ARZ-104 verify approved=true -> beklenen: HTTP 200, status=closed" -ForegroundColor Cyan
    Invoke-Api POST "/api/tickets/ARZ-104/verify" @{ approved = $true } | Out-Null

    Write-Host "`n[9] Kapanmis ARZ-104 upvote -> beklenen: HTTP 400, 'Kapanmis ariza desteklenemez'" -ForegroundColor Cyan
    Invoke-Api POST "/api/tickets/ARZ-104/upvote" | Out-Null

    Write-Host "`n[10] YMK-TURNIKE aktif kayit -> beklenen: ticket = null (kapandi)" -ForegroundColor Cyan
    Invoke-Api GET "/api/tickets/active?assetId=YMK-TURNIKE" | Out-Null

    Write-Host "`n[11] Olmayan kayit ARZ-999 verify -> beklenen: HTTP 404" -ForegroundColor Cyan
    Invoke-Api POST "/api/tickets/ARZ-999/verify" @{ approved = $true } | Out-Null

    Write-Host "`n[12] Liste sirasi -> beklenen: ARZ-102(14), ARZ-101(9), ARZ-103(4), ARZ-105(1), en sonda ARZ-104(2, closed)" -ForegroundColor Cyan
    $list = Invoke-Api GET "/api/tickets" 6>$null
    Write-Host ("SIRA: " + (($list.tickets | ForEach-Object { "$($_.id)($($_.affectedCount),$($_.status))" }) -join ", ")) -ForegroundColor Green
}

# ---------------- Faz 6: Uctan uca akis (BACKEND_PROMPT.md protokolu) ----------------
function Test-Faz6 {
    New-TestFiles
    $rows = New-Object System.Collections.ArrayList
    function Check($step, $expected, $actual) {
        $ok = ($expected -eq $actual)
        [void]$rows.Add([pscustomobject]@{ Adim = $step; Beklenen = $expected; Gercek = $actual; Sonuc = $(if ($ok) { "GECTI" } else { "KALDI" }) })
    }

    Invoke-Api POST "/api/demo/reset" 6>$null | Out-Null

    $r = Invoke-Api GET "/api/health" 6>$null
    Check "1 Health" "200 ok" "$LastHttp $($r.status)"

    $r = Invoke-Api GET "/api/tickets/active?assetId=M204-PROJ" 6>$null
    Check "2 M204 aktif kayit" "200 null" "$LastHttp $(if ($null -eq $r.ticket) { 'null' } else { $r.ticket.id })"

    $r = Invoke-Api POST "/api/tickets" $m204 6>$null
    Check "3 Yeni ariza" "201 ARZ-105 1 False" "$LastHttp $($r.ticket.id) $($r.ticket.affectedCount) $($r.duplicatePrevented)"

    $r = Invoke-Api POST "/api/tickets" $m204 6>$null
    Check "4 Mukerrer onleme" "200 ARZ-105 2 True" "$LastHttp $($r.ticket.id) $($r.ticket.affectedCount) $($r.duplicatePrevented)"

    $up = Invoke-Upload $testPng 6>$null
    Check "5a Fotograf yukleme" "200 /uploads/" "$LastHttp $(if ($up.url -like '/uploads/*.png') { '/uploads/' } else { $up.url })"

    $r = Invoke-Api PATCH "/api/tickets/ARZ-105/status" @{ status = "resolved_pending_approval"; resolutionPhotoUrl = $up.url; resolutionNote = "Kablo degistirildi" } 6>$null
    Check "5b Cozuldu-onay bekliyor" "200 resolved_pending_approval True" "$LastHttp $($r.ticket.status) $($r.ticket.resolutionPhotoUrl -eq $up.url)"

    $r = Invoke-Api POST "/api/tickets/ARZ-105/verify" @{ approved = $false; feedback = "Hala goruntu yok" } 6>$null
    $reopened = ($null -eq $r.ticket.resolutionPhotoUrl) -and ($null -eq $r.ticket.resolutionNote) -and ($r.ticket.description -like "*Hala goruntu yok")
    Check "5c Verify ret ile yeniden acma" "200 reported True" "$LastHttp $($r.ticket.status) $reopened"

    $r = Invoke-Api POST "/api/demo/reset" 6>$null
    Check "5d Demo reset" "200 4" "$LastHttp $($r.count)"

    $r = Invoke-Api GET "/api/tickets/active?assetId=M204-PROJ" 6>$null
    Check "5e Reset sonrasi M204" "200 null" "$LastHttp $(if ($null -eq $r.ticket) { 'null' } else { $r.ticket.id })"

    $rows | Format-Table -AutoSize | Out-String -Width 200 | Write-Host
    $passed = @($rows | Where-Object { $_.Sonuc -eq "GECTI" }).Count
    Write-Host "SONUC: $passed / $($rows.Count) adim gecti" -ForegroundColor $(if ($passed -eq $rows.Count) { "Green" } else { "Red" })
}
