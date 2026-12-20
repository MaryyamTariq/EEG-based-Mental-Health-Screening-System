from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text, Boolean, Float
from sqlalchemy.orm import relationship
from backend.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(30), nullable=False, default="clinician")  # clinician, admin, researcher

    # US-02: License verification
    license_file_path = Column(String(255), nullable=True)
    verification_status = Column(String(30), default="pending")  # pending, approved, rejected

    # US-05: Session tracking
    last_active_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    eeg_records = relationship("EEGRecord", back_populates="owner")
    subject_profiles = relationship("SubjectProfile", back_populates="created_by_user")


class SubjectProfile(Base):
    """US-07 & US-10: Anonymous patient profile linked to SUBJ-XXXX and retention/archiving."""
    __tablename__ = "subject_profiles"

    id = Column(Integer, primary_key=True, index=True)
    subject_code = Column(String(40), unique=True, index=True, nullable=False)  # e.g., SUBJ-1026
    age_group = Column(String(30), nullable=False)        # e.g., 18-25, 26-35, 36-45
    biological_sex = Column(String(20), nullable=False)   # e.g., Male, Female, Other
    baseline_phq9 = Column(Integer, nullable=True)        # Optional baseline PHQ-9 score (0-27)

    # US-10: Archiving & retention tracking
    is_archived = Column(Boolean, default=False, index=True, nullable=False)
    archived_at = Column(DateTime(timezone=True), nullable=True)

    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    created_by_user = relationship("User", back_populates="subject_profiles")
    eeg_records = relationship(
        "EEGRecord",
        back_populates="subject_profile",
        cascade="all, delete-orphan",
    )


class EEGRecord(Base):
    __tablename__ = "eeg_records"

    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(String(40), index=True, nullable=False)  # e.g., SUBJ-1026 (multiple sessions allowed for US-09)
    subject_profile_id = Column(Integer, ForeignKey("subject_profiles.id"), nullable=True, index=True)

    # US-09: Follow-up session tracking
    session_number = Column(Integer, default=1, nullable=False)

    # US-08: Screening risk level for filtering
    risk_level = Column(String(20), default="Pending", index=True, nullable=False)  # Low, Moderate, High, Pending
    risk_score = Column(Float, nullable=True)

    original_filename = Column(String(255), nullable=False)
    sanitized_filename = Column(String(255), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    anonymization_status = Column(String(30), default="anonymized")
    notes = Column(Text, nullable=True)

    # US-15: Background async processing status
    processing_status = Column(String(30), default="queued", index=True, nullable=False)  # queued, processing, completed, failed
    processing_error = Column(Text, nullable=True)

    # US-10: Record archiving flag
    is_archived = Column(Boolean, default=False, index=True, nullable=False)
    archived_at = Column(DateTime(timezone=True), nullable=True)

    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    owner = relationship("User", back_populates="eeg_records")
    subject_profile = relationship("SubjectProfile", back_populates="eeg_records")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_email = Column(String(150), nullable=True)
    action = Column(String(100), nullable=False)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))