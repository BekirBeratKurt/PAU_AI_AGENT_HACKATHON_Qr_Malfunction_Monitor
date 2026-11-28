import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "tickets.db"
UPLOADS_DIR = BASE_DIR / "uploads"
SEED_SVG_NAME = "seed_resolved.svg"

UPLOADS_DIR.mkdir(exist_ok=True)

# ---------------------------------------------------------------------------
# SEED VERİLERİ — Demo verisini değiştirmek için sadece bu listeyi düzenleyin.
# (id, assetId, building, room, device, category, status, affectedCount
#  CONTEXT.md §5 ile birebir aynıdır; M204-PROJ burada OLMAMALI.)
# ---------------------------------------------------------------------------
SEED_TICKETS = [
    {
        "id": "ARZ-101",
        "assetId": "KUT-PRIZ-201",
        "building": "Kütüphane",
        "room": "2. Kat Sessiz Alan",
        "device": "Çalışma Masası Prizi",
        "category": "Elektrik / Priz",
        "description": "4'lü grup prizde elektrik yok",
        "reportPhotoUrl": None,
        "resolutionPhotoUrl": None,
        "resolutionNote": None,
        "status": "reported",
        "affectedCount": 9,
        "createdAt": "2026-11-28T09:15:00Z",
        "updatedAt": "2026-11-28T09:15:00Z",
    },
    {
        "id": "ARZ-102",
        "assetId": "BBLOK-ASNS-1",
        "building": "B Blok",
        "room": "Zemin Kat",
        "device": "Asansör #1",
        "category": "Mekanik / Asansör",
        "description": "Asansör katlar arasında duruyor, kapı geç açılıyor",
        "reportPhotoUrl": None,
        "resolutionPhotoUrl": None,
        "resolutionNote": None,
        "status": "assigned",
        "affectedCount": 14,
        "createdAt": "2026-11-28T08:30:00Z",
        "updatedAt": "2026-11-28T09:00:00Z",
    },
    {
        "id": "ARZ-103",
        "assetId": "F105-KLIMA",
        "building": "Fen Edebiyat",
        "room": "F-105",
        "device": "Klima Ünitesi",
        "category": "Isıtma / Soğutma",
        "description": "Klima çalışıyor ama sıcak hava üflemiyor",
        "reportPhotoUrl": None,
        "resolutionPhotoUrl": None,
        "resolutionNote": None,
        "status": "waiting_part",
        "affectedCount": 4,
        "createdAt": "2026-11-28T08:45:00Z",
        "updatedAt": "2026-11-28T09:30:00Z",
    },
    {
        "id": "ARZ-104",
        "assetId": "YMK-TURNIKE",
        "building": "Yemekhane",
        "room": "Ana Giriş",
        "device": "Turnike Okuyucu",
        "category": "Donanım / Erişim",
        "description": "Kart okutulduğunda turnike tepki vermiyor",
        "reportPhotoUrl": None,
        "resolutionPhotoUrl": f"/uploads/{SEED_SVG_NAME}",
        "resolutionNote": "Okuyucu sensör temizlendi, test edildi",
        "status": "resolved_pending_approval",
        "affectedCount": 2,
        "createdAt": "2026-11-28T08:00:00Z",
        "updatedAt": "2026-11-28T09:45:00Z",
    },
]

COLUMNS = [
    "id", "assetId", "building", "room", "device", "category", "description",
    "reportPhotoUrl", "resolutionPhotoUrl", "resolutionNote", "status",
    "affectedCount", "createdAt", "updatedAt",
]

SEED_SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
  <rect width="640" height="420" fill="#f1f5f9"/>
  <rect x="170" y="90" width="300" height="190" rx="18" fill="#334155"/>
  <rect x="200" y="120" width="240" height="90" rx="10" fill="#0f172a"/>
  <circle cx="320" cy="245" r="20" fill="#22c55e"/>
  <circle cx="470" cy="110" r="46" fill="#16a34a"/>
  <path d="M448 110 l15 15 l30 -32" fill="none" stroke="#ffffff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="320" y="340" font-family="Arial, sans-serif" font-size="28" font-weight="bold" fill="#0f172a" text-anchor="middle">Onarım Tamamlandı</text>
  <text x="320" y="375" font-family="Arial, sans-serif" font-size="18" fill="#475569" text-anchor="middle">Okuyucu sensör temizlendi, test edildi</text>
</svg>
"""


def now_iso() -> str:
    """UTC ISO-8601, 'Z' sonekli zaman damgası."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@contextmanager
def get_conn():
    """İstek bazlı bağlantı: başarıda commit, hatada rollback, her durumda close."""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def row_to_dict(row):
    return dict(row) if row is not None else None


def _create_table(conn):
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS tickets (
            id                 TEXT PRIMARY KEY,
            assetId            TEXT NOT NULL,
            building           TEXT NOT NULL,
            room               TEXT NOT NULL,
            device             TEXT NOT NULL,
            category           TEXT NOT NULL,
            description        TEXT NOT NULL,
            reportPhotoUrl     TEXT,
            resolutionPhotoUrl TEXT,
            resolutionNote     TEXT,
            status             TEXT NOT NULL,
            affectedCount      INTEGER NOT NULL,
            createdAt          TEXT NOT NULL,
            updatedAt          TEXT NOT NULL
        )
        """
    )


def _ensure_seed_svg():
    path = UPLOADS_DIR / SEED_SVG_NAME
    if not path.exists():
        path.write_text(SEED_SVG, encoding="utf-8")


def _insert_seed(conn):
    placeholders = ", ".join("?" for _ in COLUMNS)
    conn.executemany(
        f"INSERT INTO tickets ({', '.join(COLUMNS)}) VALUES ({placeholders})",
        [tuple(t[c] for c in COLUMNS) for t in SEED_TICKETS],
    )


def init_db():
    """Uygulama açılışında: tablo yoksa oluştur, boşsa seed yükle."""
    _ensure_seed_svg()
    with get_conn() as conn:
        _create_table(conn)
        if conn.execute("SELECT COUNT(*) FROM tickets").fetchone()[0] == 0:
            _insert_seed(conn)


def reset_and_seed() -> int:
    """Tüm kayıtları siler ve seed verilerini yeniden yükler."""
    _ensure_seed_svg()
    with get_conn() as conn:
        _create_table(conn)
        conn.execute("DELETE FROM tickets")
        _insert_seed(conn)
    return len(SEED_TICKETS)
