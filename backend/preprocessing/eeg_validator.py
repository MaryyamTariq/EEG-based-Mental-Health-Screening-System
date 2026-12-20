import os
from typing import Dict, Any, List
import struct

ALLOWED_EXTENSIONS = {".edf", ".bdf", ".csv", ".txt"}
MAX_FILE_SIZE_MB = 50
MIN_CHANNELS_REQUIRED = 19

STANDARD_10_20_CHANNELS: List[str] = [
    "Fp1", "Fp2", "F7", "F3", "Fz", "F4", "F8",
    "T3", "C3", "Cz", "C4", "T4", "T5", "P3",
    "Pz", "P4", "T6", "O1", "O2"
]


def _inspect_edf_bdf_header(file_path: str, ext: str) -> Dict[str, Any]:
    """
    US-12: Lightweight binary header validator for EDF/BDF files.
    Reads the standard 256-byte fixed header + channel count without loading the full signal.
    """
    file_size = os.path.getsize(file_path)
    if file_size < 256:
        return {
            "valid": False,
            "error": f"Corrupted {ext.upper()} header: file is smaller than 256 bytes ({file_size} bytes)."
        }

    with open(file_path, "rb") as f:
        header = f.read(256)

    # First 8 bytes: Version ("0       " for EDF, "\xffBIOSEMI" for BDF)
    version_bytes = header[0:8]
    if ext == ".edf" and not version_bytes.startswith(b"0"):
        return {
            "valid": False,
            "error": "Invalid EDF header: version field does not start with '0'."
        }
    if ext == ".bdf" and version_bytes != b"\xffBIOSEMI":
        return {
            "valid": False,
            "error": "Invalid BDF header: expected BioSemi BDF signature."
        }

    # Bytes 184..192: number of bytes in header record
    # Bytes 236..244: number of data records
    # Bytes 244..252: duration of a data record (in seconds)
    # Bytes 252..256: number of signals (channels)
    try:
        num_header_bytes = int(header[184:192].decode("ascii", errors="strict").strip())
        num_data_records = int(header[236:244].decode("ascii", errors="strict").strip())
        duration_sec = float(header[244:252].decode("ascii", errors="strict").strip())
        num_channels = int(header[252:256].decode("ascii", errors="strict").strip())
    except ValueError:
        return {
            "valid": False,
            "error": f"Corrupted {ext.upper()} header: numeric metadata fields are unreadable."
        }

    if num_channels <= 0:
        return {
            "valid": False,
            "error": f"Invalid {ext.upper()} header: channel count must be greater than 0."
        }

    expected_min_header = 256 + (num_channels * 256)
    if num_header_bytes < expected_min_header or file_size < num_header_bytes:
        return {
            "valid": False,
            "error": f"Truncated or corrupted {ext.upper()} header (expected at least {expected_min_header} header bytes)."
        }

    if num_data_records == 0:
        return {
            "valid": False,
            "error": f"Invalid {ext.upper()} file: contains 0 data records."
        }

    return {
        "valid": True,
        "channel_count": num_channels,
        "duration_per_record_sec": duration_sec,
        "num_data_records": num_data_records,
        "meets_min_channels": num_channels >= MIN_CHANNELS_REQUIRED,
    }


def _inspect_csv_txt_header(file_path: str) -> Dict[str, Any]:
    """US-12 & US-13: Validates CSV/TXT EEG header, channel count, and flat-line signal."""
    try:
        with open(file_path, "r", encoding="utf-8", errors="strict") as f:
            lines = [line.strip() for _, line in zip(range(200), f) if line.strip()]
    except Exception:
        return {
            "valid": False,
            "error": "Corrupted text/CSV EEG file: unable to read UTF-8 content."
        }

    if len(lines) < 2:
        return {
            "valid": False,
            "error": "Invalid CSV/TXT EEG file: header or signal rows are missing."
        }

    delimiter = "," if "," in lines[0] else "\t" if "\t" in lines[0] else None
    header_cols = [c.strip() for c in (lines[0].split(delimiter) if delimiter else lines[0].split())]
    if len(header_cols) == 0:
        return {
            "valid": False,
            "error": "Invalid CSV/TXT header: no columns detected."
        }

    # Check sample data rows for flat-lining (zero variance) or non-numeric corruption
    sample_values = []
    for row in lines[1:]:
        parts = row.split(delimiter) if delimiter else row.split()
        if len(parts) != len(header_cols):
            continue
        try:
            vals = [float(p) for p in parts]
            sample_values.append(vals)
        except ValueError:
            return {
                "valid": False,
                "error": "Corrupted signal data: non-numeric values detected in EEG rows."
            }

    if not sample_values:
        return {
            "valid": False,
            "error": "Invalid EEG file: no valid numeric signal rows found."
        }

    # Flat-line check across sampled rows (US-13)
    first_row = sample_values[0]
    if all(all(abs(v - first_row[i]) < 1e-12 for i, v in enumerate(row)) for row in sample_values[1:]):
        if len(sample_values) >= 5:
            return {
                "valid": False,
                "error": "Out-of-distribution signal detected: EEG appears to be flat-lining (zero variance)."
            }

    return {
        "valid": True,
        "channel_count": len(header_cols),
        "meets_min_channels": len(header_cols) >= MIN_CHANNELS_REQUIRED,
    }


def validate_eeg_file(file_path: str) -> Dict[str, Any]:
    """
    US-12 & US-13: Validates format, size, header integrity, channel count,
    and basic signal health prior to ingestion into the MNE-Python pipeline.
    """
    if not os.path.exists(file_path):
        return {"valid": False, "error": f"File not found: {file_path}"}

    _, ext = os.path.splitext(file_path)
    ext = ext.lower()
    if ext not in ALLOWED_EXTENSIONS:
        return {
            "valid": False,
            "error": f"Unsupported file format '{ext}'. Allowed: {sorted(ALLOWED_EXTENSIONS)}"
        }

    size_bytes = os.path.getsize(file_path)
    if size_bytes == 0:
        return {"valid": False, "error": "Uploaded EEG file is empty (0 bytes)."}

    size_mb = size_bytes / (1024 * 1024)
    if size_mb > MAX_FILE_SIZE_MB:
        return {
            "valid": False,
            "error": f"File size ({size_mb:.2f} MB) exceeds maximum limit of {MAX_FILE_SIZE_MB} MB."
        }

    if ext in {".edf", ".bdf"}:
        header_check = _inspect_edf_bdf_header(file_path, ext)
    else:
        header_check = _inspect_csv_txt_header(file_path)

    if not header_check.get("valid"):
        return header_check

    return {
        "valid": True,
        "file_name": os.path.basename(file_path),
        "format": ext,
        "size_mb": round(size_mb, 2),
        "channel_count": header_check.get("channel_count"),
        "expected_min_channels": MIN_CHANNELS_REQUIRED,
        "meets_min_channels": header_check.get("meets_min_channels", False),
        "montage_reference": "10-20 International System",
        "status": "READY_FOR_PREPROCESSING",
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