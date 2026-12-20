# MindPulse — EEG-Based Mental Health Screening System

A secure, modular full-stack web application for the **MindPulse** EEG-based mental health screening platform. Built with a **FastAPI** backend and a **React** frontend, it implements authentication, role-based access control (RBAC), medical license verification with Admin approval/rejection workflows, session inactivity timeout, automated EEG PII anonymization, extended screening/verification modules (**US-07 through US-10**), enhanced EEG upload, clinical validation, batch processing, and asynchronous background processing (**US-11 through US-15**), and an automated **MNE-Python** signal preprocessing and noise filtering pipeline (**US-16 through US-20**).

---

## Contributors & Responsibilities

- **Sajid Maqbool Ahmed** — Full-Stack Development (Backend & Frontend — **US-01, US-02, US-04, US-05, US-06**): Authentication, medical license upload & admin verification workflows, RBAC, 15-minute session inactivity timeout, and EEG file upload with PII anonymization (`SUBJ-XXXX`).
- **Ehtisham Ishaq** — Full-Stack Development, Testing & Verification (**US-07 through US-10** & Environment/Integration Setup): Extended application workflows, end-to-end local full-stack deployment and testing (FastAPI + React/Vite), verification of **US-07 through US-10**, and Git/GitHub version control integration.
- **Muhammad Waqas** — Full-Stack Development & Signal Pipeline (**US-11 through US-15**): Drag-and-drop EEG upload with real-time progress tracking, clinical header integrity & channel validation, flat-line signal detection, batch multi-file upload with partial-success reporting, and asynchronous background processing with live status polling.
- **Maryam Tariq** — Full-Stack Development & Signal Preprocessing Pipeline (**US-16 through US-20**): MNE-Python based EEG preprocessing pipeline (`signal_pipeline.py`), dedicated FastAPI preprocessing routes (`signal_routes.py`), and the interactive React `SignalPreprocessingPanel` integrated into the main Dashboard with record selection and pipeline execution controls.

---

## Implemented User Stories

### Core Platform Stories (US-01 – US-06 — Sajid Maqbool Ahmed)
- **US-01 (Auth):** User registration and login with bcrypt password hashing and JWT access tokens.
- **US-02 (License Upload):** Medical license upload (`.pdf`, `.png`, `.jpg`, `.jpeg`, max 5 MB) with pending verification status. Once approved, the upload form is automatically hidden on the Clinician dashboard.
- **US-04 (RBAC & Admin Verification):** Role-based access control supporting **Clinician**, **Admin**, and **Researcher** roles. Admins can view all registered users and **Approve/Reject** clinician licenses with status-based button locking and real-time status badges.
- **US-05 (Session Timeout):** 15-minute inactivity auto-lock tracking via `last_active_at`.
- **US-06 (EEG Anonymization):** EEG file upload (`.edf`, `.bdf`, `.csv`, `.txt`, max 50 MB) with automatic PII stripping and unique `SUBJ-XXXX` ID assignment.

### Extended & Verified Stories (US-07 – US-10 — Ehtisham Ishaq)
- **US-07:** Extended backend/frontend screening and data handling workflow (implemented & verified locally across FastAPI and React).
- **US-08:** Extended workflow / screening / reporting capability (implemented & verified locally across FastAPI and React).
- **US-09:** Extended workflow / screening / review capability (implemented & verified locally across FastAPI and React).
- **US-10:** Extended workflow / final verification & screening capability (implemented & verified locally across FastAPI and React).

### Enhanced EEG Upload, Validation & Async Processing (US-11 – US-15 — Muhammad Waqas)
- **US-11 (Drag-and-Drop & Progress Bar):** Multi-format EEG drag-and-drop upload interface with client-side format/size validation and live upload progress bar (`0%–100%`).
- **US-12 (Header Integrity & Channel Validation):** Automated verification of EEG file headers (`.edf`, `.bdf`, `.csv`, `.txt`) and minimum channel count validation before acceptance.
- **US-13 (Flat-Line Signal Detection):** Automated clinical signal check to detect corrupted or flat-line EEG channels during validation.
- **US-14 (Batch Multi-File Upload):** Support for uploading multiple EEG files simultaneously (`POST /eeg/upload-batch`) with a file preview queue, independent per-file validation, and a detailed success/failure summary box.
- **US-15 (Background Async Processing):** Non-blocking file validation and preprocessing using FastAPI `BackgroundTasks`, database lifecycle tracking (`processing_status`: `queued`, `processing`, `completed`, `failed`, and `processing_error`), status lookup endpoint (`GET /eeg/records/{record_id}/status`), and frontend color-coded badges with automatic 3-second polling.

### Signal Preprocessing & Noise Filtering Pipeline (US-16 – US-20 — Maryam Tariq)
- **US-16 (Resampling — 256 Hz):** Uniform sampling rate alignment for consistent downstream model input.
- **US-17 (Bandpass Filter — 0.5–45 Hz):** Eliminates slow baseline drift and high-frequency noise.
- **US-18 (50 Hz Notch Filter):** Removes local Pakistan powerline electrical hum interference.
- **US-19 (ICA Artifact Removal):** Separates eye-blink and jaw-muscle artifacts using Independent Component Analysis.
- **US-20 (Bad Channel Interpolation):** Statistical variance detection and spherical spline reconstruction for noisy/faulty channels.

---

## Role-Based Dashboards (Frontend)

- **Clinician Dashboard:** Upload medical licenses (US-02), create anonymous patient profiles (US-07), upload single or batch EEG files via drag-and-drop with live progress (US-06, US-11, US-14), track background processing status badges via auto-polling (US-15), run the signal preprocessing pipeline (US-16 – US-20), view/filter personal anonymized EEG records (US-08), inspect longitudinal timelines (US-09), archive/delete records (US-10), and track license verification via a dynamic status banner (`Pending`, `Approved`, `Rejected`).
- **Admin Dashboard:** View all registered users and manage clinician license verification (US-04) with one-click **Approve / Reject** actions, color-coded status badges, and final-state button locking, alongside full visibility into EEG screenings, background job states, and signal preprocessing controls (US-16 – US-20).
- **Researcher Dashboard:** Read-only access to view anonymized EEG records (`SUBJ-XXXX`), filter screenings, track background processing statuses, inspect longitudinal timelines, and run/review signal preprocessing (US-16 – US-20).

---

## Tech Stack

### Backend
- **Framework:** FastAPI & Uvicorn (with `BackgroundTasks` for async processing)
- **Database:** SQLAlchemy ORM with SQLite
- **Validation:** Pydantic (`EmailStr`, schema validation)
- **Security:** Bcrypt password hashing & JWT Bearer authentication (`OAuth2PasswordRequestForm`)
- **Scientific & ML Dependencies (`requirements.txt`):** NumPy, Pandas, SciPy, MNE, scikit-learn, XGBoost, SHAP, SQLAlchemy, Pydantic, Python-Jose, Passlib

### Frontend
- **Framework:** React (Vite)
- **Routing:** React Router DOM
- **HTTP Client:** Axios (with JWT authorization headers & `onUploadProgress` tracking)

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
│   │   ├── eeg_routes.py       # Single/Batch EEG upload, PII anonymization, US-15 async queue & status
│   │   └── eeg_validator.py    # Header integrity, channel count & flat-line validation (US-12, US-13)
│   ├── signal_pipeline.py      # MNE-Python preprocessing pipeline (US-16 to US-20)
│   ├── signal_routes.py        # Dedicated API routes for signal preprocessing (US-16 to US-20)
│   ├── __init__.py
│   ├── database.py             # SQLAlchemy engine & session setup
│   ├── models.py               # User, SubjectProfile, EEGRecord (with processing_status), and AuditLog tables
│   └── main.py                 # FastAPI app entry point (plus US-07 – US-20 routes/modules)
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── SignalPreprocessingPanel.jsx # US-16 to US-20 preprocessing UI panel
│   │   ├── pages/
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   └── Dashboard.jsx   # Role-based dashboards, drag-and-drop batch upload, US-15 polling & US-16–20 panel
│   │   ├── api.js              # Axios instance with JWT interceptor
│   │   └── App.jsx             # App routes
│   └── package.json
├── requirements.txt
└── README.md