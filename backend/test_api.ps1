# Backend API test komutlari (BackendPlan.md fazlarina gore)
# Kullanim: backend klasorunde, venv aktifken ve sunucu calisirken:
#   . .\test_api.ps1      (fonksiyonlari yukler)
#   Test-Faz0             (veya ilgili faz)

$base = "http://localhost:8000"

function Send-Json($method, $path, $obj) {
    $json = $obj | ConvertTo-Json -Depth 5
    Invoke-RestMethod -Uri "$base$path" -Method $method `
        -Body ([Text.Encoding]::UTF8.GetBytes($json)) `
        -ContentType "application/json; charset=utf-8"
}

# ---------------- Faz 0: Ortam ----------------
function Test-Faz0 {
    python --version
    python -c "import fastapi, uvicorn, multipart; print('ok')"
}
