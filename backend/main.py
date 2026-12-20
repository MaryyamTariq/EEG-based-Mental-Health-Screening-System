from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.auth.auth_routes import router as auth_router
from backend.database import Base, engine
from backend.preprocessing.eeg_routes import router as eeg_router

# Automatically create database tables on startup
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="MindPulse - EEG Mental Health Screening API",
    description="Backend API covering Auth, License Upload, RBAC, Session Timeout, and EEG Anonymization (US-01, US-02, US-04, US-05, US-06).",
    version="1.0.0",
)

# CORS setup for frontend integration / cloud deployment
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register Routers
app.include_router(auth_router)
app.include_router(eeg_router)
from backend.preprocessing.signal_routes import router as signal_router
app.include_router(signal_router)


@app.get("/", tags=["Health Check"])
def root():
    return {
        "status": "running",
        "service": "MindPulse Backend API",
        "docs_url": "/docs",
    }