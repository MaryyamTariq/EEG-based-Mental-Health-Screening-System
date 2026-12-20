from datetime import datetime, timezone
import random
import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from backend.preprocessing.signal_pipeline import preprocess_eeg_file
from backend.auth.security import get_current_user
from backend.database import SessionLocal, get_db
from backend.models import AuditLog, EEGRecord, SubjectProfile, User
from backend.preprocessing.eeg_validator import validate_eeg_file

router = APIRouter(prefix="/eeg", tags=["EEG Upload, Privacy & Screening (US-06 to US-15)"])

EEG_UPLOAD_DIR = Path("uploads/eeg_anonymized")
EEG_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_EEG_EXTENSIONS = {".edf", ".bdf", ".csv", ".txt"}


# ==================== Pydantic Schemas ====================

class SubjectProfileCreate(BaseModel):
    age_group: str = Field(..., min_length=2, max_length=30, examples=["18-25", "26-35", "36-45"])
    biological_sex: str = Field(..., min_length=2, max_length=20, examples=["Male", "Female", "Other"])
    baseline_phq9: Optional[int] = Field(default=None, ge=0, le=27)


class SubjectProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subject_code: str
    age_group: str
    biological_sex: str
    baseline_phq9: Optional[int] = None
    is_archived: bool
    archived_at: Optional[datetime] = None
    created_at: datetime


class EEGRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subject_id: str
    subject_profile_id: Optional[int] = None
    session_number: int
    risk_level: str
    risk_score: Optional[float] = None
    sanitized_filename: str
    file_size_bytes: int
    anonymization_status: str
    processing_status: str
    processing_error: Optional[str] = None
    notes: Optional[str] = None
    is_archived: bool
    created_at: datetime


class EEGProcessingStatusResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    subject_id: str
    sanitized_filename: str
    processing_status: str
    processing_error: Optional[str] = None


class SubjectTimelineResponse(BaseModel):
    subject: SubjectProfileResponse
    total_sessions: int
    timeline: list[EEGRecordResponse]


class BatchFailedFile(BaseModel):
    filename: str
    error: str


class BatchUploadResponse(BaseModel):
    total_files: int
    succeeded_count: int
    failed_count: int
    uploaded_records: list[EEGRecordResponse]
    failed_files: list[BatchFailedFile]


class ActionMessageResponse(BaseModel):
    message: str


# ==================== Helper Functions ====================

def generate_unique_subject_id(db: Session) -> str:
    """Generates a unique anonymized Subject ID like SUBJ-4821 across profiles and records."""
    for _ in range(10000):
        subject_id = f"SUBJ-{random.randint(1000, 9999)}"
        in_profiles = db.query(SubjectProfile).filter(SubjectProfile.subject_code == subject_id).first()
        in_records = db.query(EEGRecord).filter(EEGRecord.subject_id == subject_id).first()
        if not in_profiles and not in_records:
            return subject_id
    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Unable to allocate a unique SUBJ-ID at the moment.",
    )


def log_action(db: Session, email: Optional[str], action: str, details: str = "") -> None:
    entry = AuditLog(user_email=email, action=action, details=details)
    db.add(entry)
    db.commit()


def _ensure_not_archived_or_admin(current_user: User, is_archived: bool) -> None:
    if is_archived and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Archived records can only be viewed or managed by an admin.",
        )


def run_eeg_preprocessing_job(record_id: int, file_path_str: str) -> None:
    """
    US-15: Background task that validates EEG header integrity, channel count,
    and flat-line signals asynchronously without blocking the HTTP upload response.
    """
    db = SessionLocal()
    try:
        record = db.query(EEGRecord).filter(EEGRecord.id == record_id).first()
        if not record:
            return

        record.processing_status = "processing"
        record.processing_error = None
        db.commit()

        validation = validate_eeg_file(file_path_str)
        if not validation.get("valid"):
            file_path = Path(file_path_str)
            if file_path.exists():
                file_path.unlink()
            record.processing_status = "failed"
            record.processing_error = validation.get("error", "Invalid EEG file header or signal.")
            db.commit()
            return
        output_stem = Path(record.sanitized_filename).stem
        preprocess_eeg_file(file_path_str, output_stem)
        record.processing_status = "completed"
        record.processing_error = None
        db.commit()
    except Exception as exc:
        db.rollback()
        record = db.query(EEGRecord).filter(EEGRecord.id == record_id).first()
        if record:
            record.processing_status = "failed"
            record.processing_error = str(exc)
            db.commit()
    finally:
        db.close()


async def _queue_single_eeg_upload(
    file: UploadFile,
    subject_id: Optional[str],
    risk_level: str,
    risk_score: Optional[float],
    notes: Optional[str],
    current_user: User,
    db: Session,
    background_tasks: BackgroundTasks,
) -> EEGRecord:
    """Saves the EEG file, creates a queued record, and dispatches US-15 background processing."""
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

    normalized_risk = risk_level.strip().capitalize()
    allowed_risks = {"Pending", "Low", "Moderate", "High"}
    if normalized_risk not in allowed_risks:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid risk_level. Allowed: {', '.join(sorted(allowed_risks))}",
        )

    profile: Optional[SubjectProfile] = None
    if subject_id and subject_id.strip():
        clean_subject_id = subject_id.strip().upper()
        profile = db.query(SubjectProfile).filter(SubjectProfile.subject_code == clean_subject_id).first()
        if not profile:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Subject profile '{clean_subject_id}' not found. Create an anonymous profile first.",
            )
        if profile.is_archived:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Subject profile '{clean_subject_id}' is archived.",
            )
    else:
        clean_subject_id = generate_unique_subject_id(db)
        profile = SubjectProfile(
            subject_code=clean_subject_id,
            age_group="Unspecified",
            biological_sex="Unspecified",
            baseline_phq9=None,
            is_archived=False,
            created_by=current_user.id,
        )
        db.add(profile)
        db.flush()

    existing_count = (
        db.query(EEGRecord)
        .filter(EEGRecord.subject_id == clean_subject_id)
        .count()
    )
    session_number = existing_count + 1

    sanitized_filename = f"{clean_subject_id}_s{session_number}_{uuid.uuid4().hex[:8]}{file_ext}"
    file_path = EEG_UPLOAD_DIR / sanitized_filename

    with open(file_path, "wb") as f:
        f.write(contents)

    record = EEGRecord(
        subject_id=clean_subject_id,
        subject_profile_id=profile.id,
        session_number=session_number,
        risk_level=normalized_risk,
        risk_score=risk_score,
        original_filename=original_name,
        sanitized_filename=sanitized_filename,
        file_size_bytes=len(contents),
        anonymization_status="anonymized",
        processing_status="queued",
        processing_error=None,
        notes=notes,
        is_archived=False,
        uploaded_by=current_user.id,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    # US-15: Run validation/preprocessing in background
    background_tasks.add_task(run_eeg_preprocessing_job, record.id, str(file_path))

    log_action(
        db,
        current_user.email,
        "EEG_UPLOADED_QUEUED",
        f"Queued {clean_subject_id} session #{session_number} (saved as {sanitized_filename})",
    )
    return record


# ==================== US-07: Anonymous Patient Profile ====================

@router.post("/subjects", response_model=SubjectProfileResponse, status_code=status.HTTP_201_CREATED)
def create_anonymous_subject_profile(
    payload: SubjectProfileCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    US-07: Creates an anonymous patient profile (age group, biological sex, optional baseline PHQ-9)
    linked to a newly generated anonymous SUBJ-ID without storing PII.
    """
    subject_code = generate_unique_subject_id(db)
    profile = SubjectProfile(
        subject_code=subject_code,
        age_group=payload.age_group.strip(),
        biological_sex=payload.biological_sex.strip(),
        baseline_phq9=payload.baseline_phq9,
        is_archived=False,
        created_by=current_user.id,
    )
    db.add(profile)
    db.commit()
    db.refresh(profile)

    log_action(
        db,
        current_user.email,
        "ANONYMOUS_SUBJECT_CREATED",
        f"Created profile {subject_code} (age_group={profile.age_group}, sex={profile.biological_sex})",
    )
    return profile


@router.get("/subjects", response_model=list[SubjectProfileResponse])
def list_anonymous_subjects(
    include_archived: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lists anonymous subject profiles (Admin sees all; others see their own)."""
    query = db.query(SubjectProfile)
    if current_user.role != "admin":
        query = query.filter(SubjectProfile.created_by == current_user.id)
    if not include_archived or current_user.role != "admin":
        query = query.filter(SubjectProfile.is_archived.is_(False))
    return query.order_by(SubjectProfile.created_at.desc()).all()


# ==================== US-06, US-09, US-12, US-13 & US-15: Single Async Upload ====================

@router.post("/upload", response_model=EEGRecordResponse, status_code=status.HTTP_201_CREATED)
async def upload_and_anonymize_eeg(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    subject_id: Optional[str] = Form(None),
    risk_level: str = Form("Pending"),
    risk_score: Optional[float] = Form(None),
    notes: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Single EEG file upload queued for background validation/preprocessing (US-15)."""
    return await _queue_single_eeg_upload(
        file=file,
        subject_id=subject_id,
        risk_level=risk_level,
        risk_score=risk_score,
        notes=notes,
        current_user=current_user,
        db=db,
        background_tasks=background_tasks,
    )


# ==================== US-14 & US-15: Batch Async EEG Upload ====================

@router.post("/upload-batch", response_model=BatchUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_eeg_batch(
    background_tasks: BackgroundTasks,
    files: list[UploadFile] = File(...),
    subject_id: Optional[str] = Form(None),
    risk_level: str = Form("Pending"),
    notes: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    US-14 & US-15: Batch multi-file EEG upload.
    Saves valid files immediately with status 'queued' and validates them in the background.
    """
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload at least one EEG file.",
        )

    uploaded_records: list[EEGRecord] = []
    failed_files: list[BatchFailedFile] = []

    for f in files:
        fname = Path(f.filename or "unknown.edf").name
        try:
            rec = await _queue_single_eeg_upload(
                file=f,
                subject_id=subject_id,
                risk_level=risk_level,
                risk_score=None,
                notes=notes,
                current_user=current_user,
                db=db,
                background_tasks=background_tasks,
            )
            uploaded_records.append(rec)
        except HTTPException as exc:
            failed_files.append(BatchFailedFile(filename=fname, error=str(exc.detail)))
        except Exception as exc:
            db.rollback()
            failed_files.append(BatchFailedFile(filename=fname, error=str(exc)))

    log_action(
        db,
        current_user.email,
        "EEG_BATCH_QUEUED",
        f"Batch queued: {len(uploaded_records)} queued, {len(failed_files)} failed out of {len(files)}",
    )

    return BatchUploadResponse(
        total_files=len(files),
        succeeded_count=len(uploaded_records),
        failed_count=len(failed_files),
        uploaded_records=uploaded_records,
        failed_files=failed_files,
    )


# ==================== US-15: Single Record Processing Status ====================

@router.get("/records/{record_id}/status", response_model=EEGProcessingStatusResponse)
def get_eeg_processing_status(
    record_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """US-15: Returns the background processing status for a specific EEG record."""
    record = db.query(EEGRecord).filter(EEGRecord.id == record_id).first()
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"EEG record '{record_id}' not found.",
        )

    if current_user.role != "admin" and record.uploaded_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to view this EEG record status.",
        )

    return record


# ==================== US-08: Search & Filter Screenings ====================

@router.get("/records", response_model=list[EEGRecordResponse])
def list_and_filter_eeg_records(
    subject_id: Optional[str] = Query(default=None, description="Filter by Subject ID (partial or exact)"),
    risk_level: Optional[str] = Query(default=None, description="Filter by risk level: Low, Moderate, High, Pending"),
    start_date: Optional[datetime] = Query(default=None, description="Start date/time (ISO format)"),
    end_date: Optional[datetime] = Query(default=None, description="End date/time (ISO format)"),
    include_archived: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    US-08: Searches and filters EEG screening records by Subject ID, risk level,
    and date range (Admin sees all; others see their own).
    """
    query = db.query(EEGRecord)

    if current_user.role != "admin":
        query = query.filter(EEGRecord.uploaded_by == current_user.id)

    if not include_archived or current_user.role != "admin":
        query = query.filter(EEGRecord.is_archived.is_(False))

    if subject_id and subject_id.strip():
        query = query.filter(EEGRecord.subject_id.ilike(f"%{subject_id.strip()}%"))

    if risk_level and risk_level.strip():
        query = query.filter(EEGRecord.risk_level.ilike(risk_level.strip()))

    if start_date is not None:
        if start_date.tzinfo is None:
            start_date = start_date.replace(tzinfo=timezone.utc)
        query = query.filter(EEGRecord.created_at >= start_date)

    if end_date is not None:
        if end_date.tzinfo is None:
            end_date = end_date.replace(tzinfo=timezone.utc)
        query = query.filter(EEGRecord.created_at <= end_date)

    return query.order_by(EEGRecord.created_at.desc()).all()


# ==================== US-09: Longitudinal Follow-Up Timeline ====================

@router.get("/subjects/{subject_code}/timeline", response_model=SubjectTimelineResponse)
def get_subject_follow_up_timeline(
    subject_code: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    US-09: Retrieves longitudinal follow-up EEG sessions for a given SUBJ-ID
    ordered chronologically so clinicians can track progress over time.
    """
    clean_code = subject_code.strip().upper()
    profile = db.query(SubjectProfile).filter(SubjectProfile.subject_code == clean_code).first()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Subject '{clean_code}' not found.",
        )

    _ensure_not_archived_or_admin(current_user, profile.is_archived)

    records_query = db.query(EEGRecord).filter(EEGRecord.subject_id == clean_code)
    if current_user.role != "admin":
        records_query = records_query.filter(
            EEGRecord.uploaded_by == current_user.id,
            EEGRecord.is_archived.is_(False),
        )

    sessions = records_query.order_by(EEGRecord.session_number.asc(), EEGRecord.created_at.asc()).all()
    return SubjectTimelineResponse(
        subject=profile,
        total_sessions=len(sessions),
        timeline=sessions,
    )


# ==================== US-10: Archive & Permanent Deletion ====================

@router.patch("/subjects/{subject_code}/archive", response_model=ActionMessageResponse)
def archive_subject_records(
    subject_code: str,
    confirm: bool = Query(default=False, description="Must be true to confirm archiving"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    US-10: Archives a subject profile and its linked EEG records after explicit confirmation.
    """
    if not confirm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Confirmation required (confirm=true) before archiving records.",
        )

    clean_code = subject_code.strip().upper()
    profile = db.query(SubjectProfile).filter(SubjectProfile.subject_code == clean_code).first()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Subject '{clean_code}' not found.",
        )

    if current_user.role != "admin" and profile.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to archive this subject record.",
        )

    now_utc = datetime.now(timezone.utc)
    profile.is_archived = True
    profile.archived_at = now_utc

    linked_records = db.query(EEGRecord).filter(EEGRecord.subject_id == clean_code).all()
    for rec in linked_records:
        rec.is_archived = True
        rec.archived_at = now_utc

    db.commit()
    log_action(
        db,
        current_user.email,
        "SUBJECT_ARCHIVED",
        f"Archived {clean_code} and {len(linked_records)} linked EEG record(s)",
    )
    return ActionMessageResponse(message=f"{clean_code} and linked records have been archived.")


@router.delete("/subjects/{subject_code}", response_model=ActionMessageResponse)
def permanently_delete_subject_records(
    subject_code: str,
    confirm: bool = Query(default=False, description="Must be true to confirm permanent deletion"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    US-10: Permanently deletes a subject profile, linked EEG database records,
    and stored EEG files after explicit confirmation.
    """
    if not confirm:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit confirmation (confirm=true) is required for permanent deletion.",
        )

    clean_code = subject_code.strip().upper()
    profile = db.query(SubjectProfile).filter(SubjectProfile.subject_code == clean_code).first()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Subject '{clean_code}' not found.",
        )

    if current_user.role != "admin" and profile.created_by != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not authorized to permanently delete this subject record.",
        )

    linked_records = db.query(EEGRecord).filter(EEGRecord.subject_id == clean_code).all()
    for rec in linked_records:
        stored_file = EEG_UPLOAD_DIR / Path(rec.sanitized_filename).name
        if stored_file.exists() and stored_file.is_file():
            stored_file.unlink()
        db.delete(rec)

    db.delete(profile)
    db.commit()

    log_action(
        db,
        current_user.email,
        "SUBJECT_PERMANENTLY_DELETED",
        f"Permanently deleted {clean_code} and {len(linked_records)} EEG record(s)/file(s)",
    )
    return ActionMessageResponse(message=f"{clean_code} and all associated records have been permanently deleted.")