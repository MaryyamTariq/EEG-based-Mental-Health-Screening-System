import random
import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from backend.auth.security import get_current_user
from backend.database import get_db
from backend.models import AuditLog, EEGRecord, User

router = APIRouter(prefix="/eeg", tags=["EEG Upload & Anonymization (US-06)"])

EEG_UPLOAD_DIR = Path("uploads/eeg_anonymized")
EEG_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EEG_EXTENSIONS = {".edf", ".bdf", ".csv", ".txt"}


class EEGRecordResponse(BaseModel):
    id: int
    subject_id: str
    sanitized_filename: str
    file_size_bytes: int
    anonymization_status: str
    notes: Optional[str] = None

    class Config:
        from_attributes = True


def generate_unique_subject_id(db: Session) -> str:
    """Generates a unique anonymized Subject ID like SUBJ-4821."""
    while True:
        subject_id = f"SUBJ-{random.randint(1000, 9999)}"
        exists = db.query(EEGRecord).filter(EEGRecord.subject_id == subject_id).first()
        if not exists:
            return subject_id


def log_action(db: Session, email: Optional[str], action: str, details: str = ""):
    entry = AuditLog(user_email=email, action=action, details=details)
    db.add(entry)
    db.commit()


@router.post("/upload", response_model=EEGRecordResponse, status_code=status.HTTP_201_CREATED)
async def upload_and_anonymize_eeg(
    file: UploadFile = File(...),
    notes: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Uploads an EEG file, strips PII from the filename/identifier,
    assigns a unique SUBJ-ID, and saves the anonymized record (US-06).
    """
    original_name = Path(file.filename or "unknown.edf").name
    file_ext = Path(original_name).suffix.lower()

    if file_ext not in ALLOWED_EEG_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported EEG file type. Allowed: {', '.join(sorted(ALLOWED_EEG_EXTENSIONS))}",
        )

    contents = await file.read()
    max_size = 50 * 1024 * 1024  # 50 MB limit
    if len(contents) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(contents) > max_size:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="EEG file exceeds the 50 MB size limit.",
        )

    # US-06: Strip PII from filename by generating an anonymized SUBJ-ID
    subject_id = generate_unique_subject_id(db)
    sanitized_filename = f"{subject_id}_{uuid.uuid4().hex[:8]}{file_ext}"
    file_path = EEG_UPLOAD_DIR / sanitized_filename

    with open(file_path, "wb") as f:
        f.write(contents)

    record = EEGRecord(
        subject_id=subject_id,
        original_filename=original_name,
        sanitized_filename=sanitized_filename,
        file_size_bytes=len(contents),
        anonymization_status="anonymized",
        notes=notes,
        uploaded_by=current_user.id,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    log_action(
        db,
        current_user.email,
        "EEG_UPLOADED_ANONYMIZED",
        f"Assigned {subject_id} (saved as {sanitized_filename})",
    )
    return record


@router.get("/records", response_model=list[EEGRecordResponse])
def list_eeg_records(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns anonymized EEG records (Admin sees all; others see their own)."""
    if current_user.role == "admin":
        return db.query(EEGRecord).order_by(EEGRecord.created_at.desc()).all()
    return (
        db.query(EEGRecord)
        .filter(EEGRecord.uploaded_by == current_user.id)
        .order_by(EEGRecord.created_at.desc())
        .all()
    )