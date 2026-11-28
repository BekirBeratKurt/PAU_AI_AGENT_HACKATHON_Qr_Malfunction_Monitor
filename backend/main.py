from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import db
from schemas import (
    ActiveTicketResponse,
    HealthResponse,
    ResetResponse,
    TicketCreate,
    TicketCreateResponse,
    TicketListResponse,
    TicketResponse,
)

NOT_FOUND = "Arıza kaydı bulunamadı"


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


@app.post("/api/demo/reset", response_model=ResetResponse)
def demo_reset():
    count = db.reset_and_seed()
    return {"message": "Demo verileri sıfırlandı", "count": count}
