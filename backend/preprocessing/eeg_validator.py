import os
from typing import Dict, Any, List

ALLOWED_EXTENSIONS = {".edf", ".bdf", ".csv"}
MAX_FILE_SIZE_MB = 50
MIN_CHANNELS_REQUIRED = 19

STANDARD_10_20_CHANNELS: List[str] = [
    "Fp1", "Fp2", "F7", "F3", "Fz", "F4", "F8",
    "T3", "C3", "Cz", "C4", "T4", "T5", "P3",
    "Pz", "P4", "T6", "O1", "O2"
]


def validate_eeg_file(file_path: str) -> Dict[str, Any]:
    """
    Validates format, size, and basic integrity of an uploaded EEG file
    prior to ingestion into the MNE-Python preprocessing pipeline.
    """
    if not os.path.exists(file_path):
        return {
            "valid": False,
            "error": f"File not found: {file_path}"
        }

    _, ext = os.path.splitext(file_path)
    ext = ext.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return {
            "valid": False,
            "error": f"Unsupported file format '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}"
        }

    size_mb = os.path.getsize(file_path) / (1024 * 1024)
    if size_mb > MAX_FILE_SIZE_MB:
        return {
            "valid": False,
            "error": f"File size ({size_mb:.2f} MB) exceeds maximum limit of {MAX_FILE_SIZE_MB} MB."
        }

    if size_mb == 0:
        return {
            "valid": False,
            "error": "Uploaded EEG file is empty (0 bytes)."
        }

    return {
        "valid": True,
        "file_name": os.path.basename(file_path),
        "format": ext,
        "size_mb": round(size_mb, 2),
        "expected_min_channels": MIN_CHANNELS_REQUIRED,
        "montage_reference": "10-20 International System",
        "status": "READY_FOR_PREPROCESSING"
    }


def check_channel_montage(detected_channels: List[str]) -> Dict[str, Any]:
    """
    Checks whether the detected EEG channels meet the minimum
    19-channel 10-20 clinical montage requirement.
    """
    missing = [ch for ch in STANDARD_10_20_CHANNELS if ch not in detected_channels]
    return {
        "channel_count": len(detected_channels),
        "meets_minimum": len(detected_channels) >= MIN_CHANNELS_REQUIRED and len(missing) == 0,
        "missing_channels": missing
    }


if __name__ == "__main__":
    sample_montage = check_channel_montage(STANDARD_10_20_CHANNELS)
    print("MindPulse EEG Montage Check:", sample_montage)
