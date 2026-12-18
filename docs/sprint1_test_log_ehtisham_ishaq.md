# Sprint 1 QA Test Execution Log — Ehtisham Ishaq (F2023065314)

**Project:** MindPulse — EEG-Based Mental Health Screening System  
**Student Name:** Ehtisham Ishaq  
**Student ID:** F2023065314  
**Primary Role:** EEG Signal Processing Pipeline, Quality Assurance (QA) & Testing  
**Sprint Duration:** November 12, 2026 – December 04, 2026 (3 Weeks)  
**Supervisor:** Sir Osama Tariq  

---

## 1. Sprint 1 Test Cases & Execution Summary

| Test ID | Module / User Story | Test Scenario | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| **TC-01** | Onboarding & Registration (`US-01`) | Submit registration form with valid name, email, role, and 8+ char password | Account UI validates and shows success confirmation | Validated cleanly | **PASS** |
| **TC-02** | Role-Based Login (`US-02`) | Switch between Clinician, Patient, and Admin roles on login screen | Portal redirects to role-specific dashboard | Routed correctly | **PASS** |
| **TC-03** | User Profile Edit (`US-03`) | Edit profile fields (Name, Age, Gender, Notes) and click Save | Updated details reflect immediately in profile summary | Updated correctly | **PASS** |
| **TC-04** | EEG File Upload — Valid (`US-04`) | Upload valid `.edf` / `.bdf` file (19 channels, < 50 MB) | Header validated, `SUBJ-ID` generated, channels listed | Passed validation | **PASS** |
| **TC-05** | EEG File Upload — Invalid (`US-04`) | Upload unsupported format (e.g., `.jpg` or `.txt`) | System rejects file and displays error message | Error displayed | **PASS** |
| **TC-06** | Montage Checker (`eeg_validator.py`) | Pass full 19-channel 10-20 electrode list to `check_channel_montage()` | Returns `meets_minimum: True` with empty `missing_channels` | Verified locally | **PASS** |

---

## 2. Sprint 1 Retrospective Action Item (Assigned for Sprint 2)

* **Action Item:** Maintain a centralized QA test execution log and defect tracker covering both frontend UI validation and backend MNE-Python preprocessing outputs.
* **Owner:** Ehtisham Ishaq (`F2023065314`)
* **Target Due Date:** Sprint 2

---

## 3. Planned Sprint 2 QA Coverage

- [ ] Test MNE-Python bandpass (`0.5–45 Hz`) and `50 Hz` notch filtering on noisy `.edf` recordings.
- [ ] Validate ICA ocular artifact rejection outputs and epoch segmentation.
- [ ] Verify end-to-end API response latency stays under the `< 5.0s` SLA target.
- [ ] Cross-check Dual-Pipeline AI (`XGBoost` + `ResNet18 CNN`) output consistency and XAI visual rendering (`Grad-CAM` & `SHAP`).
