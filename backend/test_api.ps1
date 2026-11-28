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
