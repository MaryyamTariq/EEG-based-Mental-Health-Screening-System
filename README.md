# MindPulse — EEG-Based Mental Health Screening System

A secure, modular full-stack web application for the **MindPulse** EEG-based mental health screening platform. Built with a **FastAPI** backend and a **React** frontend, it implements authentication, role-based access control (RBAC), medical license verification with Admin approval/rejection workflows, session inactivity timeout, automated EEG PII anonymization, and extended full-stack / screening / verification modules (**US-07 through US-10**).

---

## Contributors & Responsibilities

- **Sajid Maqbool Ahmed** — Full-Stack Development (Backend & Frontend — **US-01, US-02, US-04, US-05, US-06**): Authentication, medical license upload & admin verification workflows, RBAC, 15-minute session inactivity timeout, and EEG file upload with PII anonymization (`SUBJ-XXXX`).
- **Ehtisham Ishaq** — Full-Stack Development, Testing & Verification (**US-07 through US-10** & Environment/Integration Setup): Extended application workflows, end-to-end local full-stack deployment and testing (FastAPI + React/Vite), verification of **US-07 through US-10**, and Git/GitHub version control integration.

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

---

## Role-Based Dashboards (Frontend)

- **Clinician Dashboard:** Upload medical licenses (US-02) and EEG files (US-06), view personal anonymized EEG records, track license verification via a dynamic status banner (`Pending`, `Approved`, `Rejected`), and interact with extended screening/workflow views (**US-07 – US-10**).
- **Admin Dashboard:** View all registered users and manage clinician license verification (US-04) with one-click **Approve / Reject** actions, color-coded status badges, and final-state button locking.
- **Researcher Dashboard:** Read-only access to view anonymized EEG records (`SUBJ-XXXX`) and extended screening/record views.

---

## Tech Stack

### Backend
- **Framework:** FastAPI & Uvicorn
- **Database:** SQLAlchemy ORM with SQLite
- **Validation:** Pydantic (`EmailStr`, schema validation)
- **Security:** Bcrypt password hashing & JWT Bearer authentication (`OAuth2PasswordRequestForm`)
- **Scientific & ML Dependencies (`requirements.txt`):** NumPy, Pandas, SciPy, MNE, scikit-learn, XGBoost, SHAP, SQLAlchemy, Pydantic, Python-Jose, Passlib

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
│   └── main.py                 # FastAPI app entry point (plus US-07 – US-10 routes/modules)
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
