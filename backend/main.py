from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

import db
from schemas import (
    ActiveTicketResponse,
    HealthResponse,
    ResetResponse,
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


@app.post("/api/demo/reset", response_model=ResetResponse)
def demo_reset():
    count = db.reset_and_seed()
    return {"message": "Demo verileri sıfırlandı", "count": count}
