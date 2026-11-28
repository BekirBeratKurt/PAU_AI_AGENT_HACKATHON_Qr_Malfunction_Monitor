import math
import sqlite3
import struct
import zlib
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "tickets.db"
UPLOADS_DIR = BASE_DIR / "uploads"
# React Native <Image> SVG gösteremediği için seed görseli PNG olmalı (CONTEXT.md).
SEED_IMAGE_NAME = "seed_resolved.png"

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
        "resolutionPhotoUrl": f"/uploads/{SEED_IMAGE_NAME}",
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

def _build_seed_png(width: int = 480, height: int = 320) -> bytes:
    """Ek paket kullanmadan (zlib + struct) yeşil onay işaretli bir PNG üretir."""
    bg, green, white = (241, 245, 249), (22, 163, 74), (255, 255, 255)
    cx, cy, radius, stroke = width / 2, height / 2, 110, 14
    check = [(cx - 50, cy + 2), (cx - 14, cy + 38), (cx + 52, cy - 34)]

    def dist_to_segment(px, py, a, b):
        (ax, ay), (bx, by) = a, b
        dx, dy = bx - ax, by - ay
        t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        return math.hypot(px - (ax + t * dx), py - (ay + t * dy))

    raw = bytearray()
    for y in range(height):
        raw.append(0)  # satır filtresi: none
        for x in range(width):
            if math.hypot(x - cx, y - cy) > radius:
                color = bg
            elif min(dist_to_segment(x, y, check[0], check[1]),
                     dist_to_segment(x, y, check[1], check[2])) <= stroke:
                color = white
            else:
                color = green
            raw.extend(color)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
        + chunk(b"IEND", b"")
    )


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


def _ensure_seed_image():
    path = UPLOADS_DIR / SEED_IMAGE_NAME
    if not path.exists():
        path.write_bytes(_build_seed_png())


def _insert_seed(conn):
    placeholders = ", ".join("?" for _ in COLUMNS)
    conn.executemany(
        f"INSERT INTO tickets ({', '.join(COLUMNS)}) VALUES ({placeholders})",
        [tuple(t[c] for c in COLUMNS) for t in SEED_TICKETS],
    )


def init_db():
    """Uygulama açılışında: tablo yoksa oluştur, boşsa seed yükle."""
    _ensure_seed_image()
    with get_conn() as conn:
        _create_table(conn)
        if conn.execute("SELECT COUNT(*) FROM tickets").fetchone()[0] == 0:
            _insert_seed(conn)


def reset_and_seed() -> int:
    """Tüm kayıtları siler ve seed verilerini yeniden yükler."""
    _ensure_seed_image()
    with get_conn() as conn:
        _create_table(conn)
        conn.execute("DELETE FROM tickets")
        _insert_seed(conn)
    return len(SEED_TICKETS)
