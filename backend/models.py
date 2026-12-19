from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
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


class EEGRecord(Base):
    __tablename__ = "eeg_records"

    id = Column(Integer, primary_key=True, index=True)
    subject_id = Column(String(40), unique=True, index=True, nullable=False)  # e.g., SUBJ-1026
    original_filename = Column(String(255), nullable=False)
    sanitized_filename = Column(String(255), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    anonymization_status = Column(String(30), default="anonymized")
    notes = Column(Text, nullable=True)

    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    owner = relationship("User", back_populates="eeg_records")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_email = Column(String(150), nullable=True)
    action = Column(String(100), nullable=False)
    details = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
