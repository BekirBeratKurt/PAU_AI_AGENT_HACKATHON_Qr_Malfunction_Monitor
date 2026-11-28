from enum import Enum
from typing import List, Literal, Optional

from pydantic import BaseModel, field_validator


class TicketStatus(str, Enum):
    reported = "reported"
    assigned = "assigned"
    waiting_part = "waiting_part"
    resolved_pending_approval = "resolved_pending_approval"
    closed = "closed"


class Ticket(BaseModel):
    id: str
    assetId: str
    building: str
    room: str
    device: str
    category: str
    description: str
    reportPhotoUrl: Optional[str] = None
    resolutionPhotoUrl: Optional[str] = None
    resolutionNote: Optional[str] = None
    status: TicketStatus
    affectedCount: int
    createdAt: str
    updatedAt: str


# ---------- İstek modelleri ----------

class TicketCreate(BaseModel):
    assetId: str
    building: str
    room: str
    device: str
    category: str
    description: str
    reportPhotoUrl: Optional[str] = None

    @field_validator("assetId", "description")
    @classmethod
    def not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Boş bırakılamaz")
        return value


class StatusUpdate(BaseModel):
    status: Literal["assigned", "waiting_part", "resolved_pending_approval"]
    resolutionPhotoUrl: Optional[str] = None
    resolutionNote: Optional[str] = None


class VerifyRequest(BaseModel):
    approved: bool
    feedback: Optional[str] = None


# ---------- Yanıt modelleri ----------

class HealthResponse(BaseModel):
    status: str


class TicketResponse(BaseModel):
    ticket: Ticket


class ActiveTicketResponse(BaseModel):
    ticket: Optional[Ticket] = None


class TicketListResponse(BaseModel):
    tickets: List[Ticket]


class TicketCreateResponse(BaseModel):
    ticket: Ticket
    duplicatePrevented: bool


class UploadResponse(BaseModel):
    url: str


class ResetResponse(BaseModel):
    message: str
    count: int
