# MindPulse — EEG-Based Mental Health Screening System

**Author:** **Sajid Maqbool Ahmed**  
**Role:** Full-Stack Development (Backend & Frontend — US-01, US-02, US-04, US-05, US-06)

A secure, modular full-stack web application for the **MindPulse** EEG-based mental health screening platform. Built with a **FastAPI** backend and a **React** frontend, it implements authentication, role-based access control (RBAC), medical license verification with Admin approval/rejection workflows, session inactivity timeout, and automated EEG PII anonymization.

---

## Implemented User Stories

- **US-01 (Auth):** User registration and login with bcrypt password hashing and JWT access tokens.
- **US-02 (License Upload):** Medical license upload (`.pdf`, `.png`, `.jpg`, `.jpeg`, max 5 MB) with pending verification status. Once approved, the upload form is automatically hidden on the Clinician dashboard.
- **US-04 (RBAC & Admin Verification):** Role-based access control supporting **Clinician**, **Admin**, and **Researcher** roles. Admins can view all registered users and **Approve/Reject** clinician licenses with status-based button locking and real-time status badges.
- **US-05 (Session Timeout):** 15-minute inactivity auto-lock tracking via `last_active_at`.
- **US-06 (EEG Anonymization):** EEG file upload (`.edf`, `.bdf`, `.csv`, `.txt`, max 50 MB) with automatic PII stripping and unique `SUBJ-XXXX` ID assignment.

---

## Role-Based Dashboards (Frontend)

- **Clinician Dashboard:** Upload medical licenses (US-02) and EEG files (US-06), view personal anonymized EEG records, and track license verification via a dynamic status banner (`Pending`, `Approved`, `Rejected`).
- **Admin Dashboard:** View all registered users and manage clinician license verification (US-04) with one-click **Approve / Reject** actions, color-coded status badges, and final-state button locking.
- **Researcher Dashboard:** Read-only access to view anonymized EEG records (`SUBJ-XXXX`).

---

## Tech Stack

### Backend
- **Framework:** FastAPI & Uvicorn
- **Database:** SQLAlchemy ORM with SQLite
- **Validation:** Pydantic (`EmailStr`, schema validation)
- **Security:** Bcrypt password hashing & JWT Bearer authentication (`OAuth2PasswordRequestForm`)

### Frontend
- **Framework:** React (Vite)
- **Routing:** React Router DOM
- **HTTP Client:** Axios (with JWT authorization headers)

---

## Project Structure

```text
EEG-based-Mental-Health-Screening-System-/
├── backend/
│   ├── auth/
│   │   ├── __init__.py
│   │   ├── auth_routes.py      # Register, Login, License Upload, Profile & Admin RBAC/Verify
│   │   └── security.py         # Hashing, JWT creation/verification, RBAC & timeout
│   ├── preprocessing/
│   │   ├── __init__.py
│   │   ├── eeg_routes.py       # EEG upload & PII anonymization (SUBJ-XXXX)
│   │   └── eeg_validator.py
│   ├── __init__.py
│   ├── database.py             # SQLAlchemy engine & session setup
│   ├── models.py               # User, EEGRecord, and AuditLog tables
│   └── main.py                 # FastAPI app entry point
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   └── Dashboard.jsx   # Role-based Clinician, Admin & Researcher dashboards
│   │   ├── api.js              # Axios instance with JWT interceptor
│   │   └── App.jsx             # App routes
│   └── package.json
├── requirements.txt
└── README.md
```

---

## API Endpoints

### Authentication & RBAC (`/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Register a new user (`clinician`, `admin`, `researcher`) |
| `POST` | `/auth/login` | Public | Authenticate user and receive JWT token |
| `POST` | `/auth/upload-license` | Authenticated | Upload medical license file for verification |
| `GET` | `/auth/me` | Authenticated | Fetch current user profile & verification status |
| `GET` | `/auth/admin/users` | Admin only | List all registered users |
| `PATCH` | `/auth/admin/users/{user_id}/verify` | Admin only | Approve or reject a clinician's medical license |

### EEG Upload & Anonymization (`/eeg`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/eeg/upload` | Authenticated | Upload EEG file and generate anonymized `SUBJ-XXXX` record |
| `GET` | `/eeg/records` | Authenticated | List anonymized EEG records (Admin sees all; others see own) |

### Health Check
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Check API service status |

---

## Local Setup & Run

### 1. Clone the repository
```bash
git clone [https://github.com/SajidandMaqbool/EEG-based-Mental-Health-Screening-System-.git](https://github.com/SajidandMaqbool/EEG-based-Mental-Health-Screening-System-.git)
cd EEG-based-Mental-Health-Screening-System-
```

### 2. Backend Setup & Run
```powershell
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn backend.main:app --reload
```
- **API Docs (Swagger UI):** `http://127.0.0.1:8000/docs`
- **Health Check:** `http://127.0.0.1:8000/`

### 3. Frontend Setup & Run
Open a new terminal in the project root:
```powershell
cd frontend
npm install
npm run dev
```
- **Frontend App:** `http://localhost:5173` (or the URL shown by Vite in your terminal)
