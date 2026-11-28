import uuid
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

import db
from schemas import (
    ActiveTicketResponse,
    HealthResponse,
    ResetResponse,
    StatusUpdate,
    TicketCreate,
    TicketCreateResponse,
    TicketListResponse,
    TicketResponse,
    UploadResponse,
    VerifyRequest,
)

NOT_FOUND = "Arıza kaydı bulunamadı"

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024
INVALID_IMAGE = "Sadece jpg, jpeg, png veya webp görsel yüklenebilir"


def is_image_bytes(data: bytes) -> bool:
    """Dosya içeriğinin gerçekten jpg/png/webp olup olmadığını imza baytlarından kontrol eder."""
    return (
        data.startswith(b"\xff\xd8\xff")                          # JPEG
        or data.startswith(b"\x89PNG\r\n\x1a\n")                  # PNG
        or (data[:4] == b"RIFF" and data[8:12] == b"WEBP")        # WEBP
    )


def fetch_ticket_or_404(conn, ticket_id: str) -> dict:
    row = conn.execute("SELECT * FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail=NOT_FOUND)
    return db.row_to_dict(row)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    yield


app = FastAPI(title="Kampüs QR Arıza API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=db.UPLOADS_DIR), name="uploads")


def _validation_message(error: dict) -> str:
    """Pydantic doğrulama hatasını kullanıcıya gösterilebilir Türkçe metne çevirir."""
    loc = [str(p) for p in error.get("loc", []) if p not in ("body", "query", "path")]
    field = loc[-1] if loc else "istek"
    err_type = error.get("type", "")
    if err_type == "missing":
        return f"Zorunlu alan eksik: {field}"
    if err_type == "value_error":  # schemas.py'deki boş alan kontrolü
        return f"{field} boş bırakılamaz"
    if field == "status":
        return "Geçersiz durum değeri"
    return f"Geçersiz değer: {field}"


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    # Frontend detail alanını düz metin olarak gösterdiği için liste yerine string dönülür.
    messages = list(dict.fromkeys(_validation_message(e) for e in exc.errors()))
    return JSONResponse(status_code=422, content={"detail": "; ".join(messages)})


@app.get("/api/health", response_model=HealthResponse)
def health():
    return {"status": "ok"}


# NOT: /api/tickets/active, /api/tickets/{id} rotasından ÖNCE tanımlanmalı.
@app.get("/api/tickets/active", response_model=ActiveTicketResponse)
def get_active_ticket(assetId: str):
    with db.get_conn() as conn:
        row = conn.execute(
            """
            SELECT * FROM tickets
            WHERE assetId = ? AND status != 'closed'
            ORDER BY createdAt DESC, updatedAt DESC
            LIMIT 1
            """,
            (assetId,),
        ).fetchone()
    return {"ticket": db.row_to_dict(row)}


@app.get("/api/tickets", response_model=TicketListResponse)
def list_tickets():
    with db.get_conn() as conn:
        rows = conn.execute(
            """
            SELECT * FROM tickets
            ORDER BY
                CASE WHEN status = 'closed' THEN 1 ELSE 0 END,
                CASE WHEN status != 'closed' THEN affectedCount END DESC,
                CASE WHEN status != 'closed' THEN createdAt END DESC,
                CASE WHEN status = 'closed' THEN updatedAt END DESC
            """
        ).fetchall()
    return {"tickets": [db.row_to_dict(r) for r in rows]}


@app.get("/api/tickets/{ticket_id}", response_model=TicketResponse)
def get_ticket(ticket_id: str):
    with db.get_conn() as conn:
        return {"ticket": fetch_ticket_or_404(conn, ticket_id)}


@app.post("/api/tickets", response_model=TicketCreateResponse, status_code=201)
def create_ticket(payload: TicketCreate, response: Response):
    with db.get_conn() as conn:
        # BEGIN IMMEDIATE: kontrol + yazma arasında başka bir isteğin araya girmesini engeller
        # (aynı assetId için eş zamanlı iki POST'ta çift kayıt oluşmaz).
        conn.execute("BEGIN IMMEDIATE")
        now = db.now_iso()

        existing = conn.execute(
            """
            SELECT id FROM tickets
            WHERE assetId = ? AND status != 'closed'
            ORDER BY createdAt DESC, updatedAt DESC
            LIMIT 1
            """,
            (payload.assetId,),
        ).fetchone()

        if existing is not None:
            conn.execute(
                "UPDATE tickets SET affectedCount = affectedCount + 1, updatedAt = ? WHERE id = ?",
                (now, existing["id"]),
            )
            response.status_code = 200
            return {"ticket": fetch_ticket_or_404(conn, existing["id"]), "duplicatePrevented": True}

        max_num = conn.execute(
            "SELECT MAX(CAST(SUBSTR(id, 5) AS INTEGER)) FROM tickets WHERE id LIKE 'ARZ-%'"
        ).fetchone()[0]
        new_id = f"ARZ-{(max_num or 100) + 1}"

        conn.execute(
            f"INSERT INTO tickets ({', '.join(db.COLUMNS)}) VALUES ({', '.join('?' for _ in db.COLUMNS)})",
            (
                new_id, payload.assetId, payload.building, payload.room, payload.device,
                payload.category, payload.description, payload.reportPhotoUrl,
                None, None, "reported", 1, now, now,
            ),
        )
        return {"ticket": fetch_ticket_or_404(conn, new_id), "duplicatePrevented": False}


@app.post("/api/tickets/{ticket_id}/upvote", response_model=TicketResponse)
def upvote_ticket(ticket_id: str):
    with db.get_conn() as conn:
        ticket = fetch_ticket_or_404(conn, ticket_id)
        if ticket["status"] == "closed":
            raise HTTPException(status_code=400, detail="Kapanmış arıza desteklenemez")
        conn.execute(
            "UPDATE tickets SET affectedCount = affectedCount + 1, updatedAt = ? WHERE id = ?",
            (db.now_iso(), ticket_id),
        )
        return {"ticket": fetch_ticket_or_404(conn, ticket_id)}


@app.patch("/api/tickets/{ticket_id}/status", response_model=TicketResponse)
def update_status(ticket_id: str, payload: StatusUpdate):
    if payload.status == "resolved_pending_approval" and not (payload.resolutionPhotoUrl or "").strip():
        raise HTTPException(status_code=400, detail="Çözüm fotoğrafı zorunludur")

    with db.get_conn() as conn:
        fetch_ticket_or_404(conn, ticket_id)

        fields = {"status": payload.status, "updatedAt": db.now_iso()}
        # Fotoğraf / not sadece istekte gönderildiyse güncellenir.
        for name in ("resolutionPhotoUrl", "resolutionNote"):
            if name in payload.model_fields_set:
                fields[name] = getattr(payload, name)

        set_clause = ", ".join(f"{k} = ?" for k in fields)
        conn.execute(f"UPDATE tickets SET {set_clause} WHERE id = ?", (*fields.values(), ticket_id))
        return {"ticket": fetch_ticket_or_404(conn, ticket_id)}


@app.post("/api/tickets/{ticket_id}/verify", response_model=TicketResponse)
def verify_ticket(ticket_id: str, payload: VerifyRequest):
    with db.get_conn() as conn:
        ticket = fetch_ticket_or_404(conn, ticket_id)
        now = db.now_iso()

        if payload.approved:
            conn.execute(
                "UPDATE tickets SET status = 'closed', updatedAt = ? WHERE id = ?",
                (now, ticket_id),
            )
        else:
            description = ticket["description"]
            feedback = (payload.feedback or "").strip()
            if feedback:
                description += f"\n[Tekrar Açıldı]: {feedback}"
            conn.execute(
                """
                UPDATE tickets
                SET status = 'reported', resolutionPhotoUrl = NULL, resolutionNote = NULL,
                    description = ?, updatedAt = ?
                WHERE id = ?
                """,
                (description, now, ticket_id),
            )
        return {"ticket": fetch_ticket_or_404(conn, ticket_id)}


@app.post("/api/upload", response_model=UploadResponse)
def upload_file(file: UploadFile = File(...)):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=INVALID_IMAGE)

    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Dosya boyutu en fazla 5 MB olabilir")
    if not is_image_bytes(data):
        raise HTTPException(status_code=400, detail=INVALID_IMAGE)

    # Kullanıcının gönderdiği dosya adı asla kullanılmaz.
    filename = f"{uuid.uuid4().hex}{ext}"
    (db.UPLOADS_DIR / filename).write_bytes(data)
    return {"url": f"/uploads/{filename}"}


@app.post("/api/demo/reset", response_model=ResetResponse)
def demo_reset():
    count = db.reset_and_seed()
    return {"message": "Demo verileri sıfırlandı", "count": count}
