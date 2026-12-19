# MindPulse — EEG-Based Mental Health Screening System (Backend)

A secure, modular FastAPI backend for the **MindPulse** EEG-based mental health screening platform, implementing authentication, role-based access control (RBAC), medical license verification, session inactivity timeout, and automated EEG PII anonymization.

## Implemented User Stories
* **US-01 (Auth):** User registration and login with bcrypt password hashing and JWT access tokens.
* **US-02 (License Upload):** Medical license upload (`.pdf`, `.png`, `.jpg`, `.jpeg`, max 5 MB) with pending verification status.
* **US-04 (RBAC):** Role-based access control supporting `clinician`, `admin`, and `researcher` roles.
* **US-05 (Session Timeout):** 15-minute inactivity auto-lock tracking via `last_active_at`.
* **US-06 (EEG Anonymization):** EEG file upload (`.edf`, `.bdf`, `.csv`, `.txt`, max 50 MB) with automatic PII stripping and unique `SUBJ-XXXX` ID assignment.

## Tech Stack
* **Framework:** FastAPI & Uvicorn
* **Database:** SQLAlchemy ORM with SQLite
* **Validation:** Pydantic (`EmailStr`, schema validation)
* **Security:** Bcrypt password hashing & JWT Bearer authentication

## Project Structure
```text
backend/
├── auth/
│   ├── __init__.py
│   ├── auth_routes.py      # Register, Login, License Upload, Profile & Admin RBAC
│   └── security.py         # Hashing, JWT creation/verification, RBAC & timeout
├── preprocessing/
│   ├── __init__.py
│   ├── eeg_routes.py       # EEG upload & PII anonymization (SUBJ-XXXX)
│   └── eeg_validator.py
├── __init__.py
├── database.py             # SQLAlchemy engine & session setup
├── models.py               # User, EEGRecord, and AuditLog tables
└── main.py                 # FastAPI app entry point
```

## API Endpoints

### Authentication & RBAC (`/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Register a new user (`clinician`, `admin`, `researcher`) |
| `POST` | `/auth/login` | Public | Authenticate user and receive JWT token |
| `POST` | `/auth/upload-license` | Authenticated | Upload medical license file for verification |
| `GET` | `/auth/me` | Authenticated | Fetch current user profile |
| `GET` | `/auth/admin/users` | Admin only | List all registered users |

### EEG Upload & Anonymization (`/eeg`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/eeg/upload` | Authenticated | Upload EEG file and generate anonymized `SUBJ-XXXX` record |
| `GET` | `/eeg/records` | Authenticated | List anonymized EEG records (Admin sees all; others see own) |

### Health Check
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Check API service status |

## Local Setup & Run

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/SajidandMaqbool/EEG-based-Mental-Health-Screening-System-.git](https://github.com/SajidandMaqbool/EEG-based-Mental-Health-Screening-System-.git)
   cd EEG-based-Mental-Health-Screening-System-
   ```

2. **Activate virtual environment & install dependencies:**
   ```powershell
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```

3. **Start the FastAPI server:**
   ```powershell
   uvicorn backend.main:app --reload
   ```

4. **Open Swagger UI to test endpoints:**
   * API Docs: `http://127.0.0.1:8000/docs`
   * Health Check: `http://127.0.0.1:8000/`

## Author
* **Sajid Maqbool Ahmed** — Backend Development (US-01, US-02, US-04, US-05, US-06)