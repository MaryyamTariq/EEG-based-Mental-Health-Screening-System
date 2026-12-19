import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from backend.auth.security import (
    create_access_token,
    get_current_user,
    hash_password,
    require_roles,
    verify_password,
)
from backend.database import get_db
from backend.models import AuditLog, User

router = APIRouter(prefix="/auth", tags=["Authentication & RBAC"])

LICENSE_UPLOAD_DIR = Path("uploads/licenses")
LICENSE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_LICENSE_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg"}


# -------------------- Pydantic Schemas --------------------
class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="clinician")  # clinician, admin, researcher


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    full_name: str
    verification_status: str


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    verification_status: str
    license_file_path: Optional[str] = None

    class Config:
        from_attributes = True


# -------------------- Helper Function --------------------
def log_action(db: Session, email: Optional[str], action: str, details: str = ""):
    entry = AuditLog(user_email=email, action=action, details=details)
    db.add(entry)
    db.commit()


# -------------------- US-01: Register & Login --------------------
@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: RegisterRequest, db: Session = Depends(get_db)):
    valid_roles = {"clinician", "admin", "researcher"}
    if payload.role not in valid_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role. Choose from: {', '.join(sorted(valid_roles))}",
        )

    existing_user = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    new_user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        verification_status="approved" if payload.role == "researcher" else "pending",
        last_active_at=datetime.now(timezone.utc),
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    log_action(db, new_user.email, "USER_REGISTERED", f"Role: {new_user.role}")
    return new_user


@router.post("/login", response_model=TokenResponse)
def login_user(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db),
):
    email = form_data.username.lower().strip()
    user = db.query(User).filter(User.email == email).first()

    if not user or not verify_password(form_data.password, user.hashed_password):
        log_action(db, email, "LOGIN_FAILED", "Invalid email or password")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Reset inactivity timer on login (US-05)
    user.last_active_at = datetime.now(timezone.utc)
    db.commit()

    access_token = create_access_token(data={"sub": user.email, "role": user.role})
    log_action(db, user.email, "LOGIN_SUCCESS", f"Role: {user.role}")

    return TokenResponse(
        access_token=access_token,
        role=user.role,
        full_name=user.full_name,
        verification_status=user.verification_status,
    )


# -------------------- US-02: License Upload --------------------
@router.post("/upload-license")
async def upload_license(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    file_ext = Path(file.filename or "").suffix.lower()
    if file_ext not in ALLOWED_LICENSE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type. Allowed: {', '.join(sorted(ALLOWED_LICENSE_EXTENSIONS))}",
        )

    safe_filename = f"user_{current_user.id}_{uuid.uuid4().hex[:8]}{file_ext}"
    file_path = LICENSE_UPLOAD_DIR / safe_filename

    contents = await file.read()
    if len(contents) > 5 * 1024 * 1024:  # 5 MB limit
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File size exceeds the 5 MB limit.",
        )

    with open(file_path, "wb") as f:
        f.write(contents)

    current_user.license_file_path = str(file_path)
    current_user.verification_status = "pending"
    db.commit()

    log_action(db, current_user.email, "LICENSE_UPLOADED", f"Saved as {safe_filename}")
    return {
        "message": "License uploaded successfully and is pending admin verification.",
        "file_path": str(file_path),
        "verification_status": current_user.verification_status,
    }


# -------------------- US-04: Protected Profile & Admin RBAC --------------------
@router.get("/me", response_model=UserResponse)
def get_my_profile(current_user: User = Depends(get_current_user)):
    return current_user


@router.get("/admin/users", response_model=list[UserResponse])
def list_all_users(
    admin_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    return db.query(User).order_by(User.created_at.desc()).all()