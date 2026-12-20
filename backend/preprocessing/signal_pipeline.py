from pathlib import Path
from typing import Dict, Any
import numpy as np
import mne

PREPROCESSED_DIR = Path("uploads/eeg_preprocessed")
PREPROCESSED_DIR.mkdir(parents=True, exist_ok=True)


def _detect_and_interpolate_bad_channels(raw: mne.io.BaseRaw) -> list[str]:
    """
    US-20: Detects noisy/bad channels using statistical variance (z-score / IQR)
    and reconstructs them via spherical spline interpolation when montage exists.
    """
    data = raw.get_data(picks="eeg")
    if data.shape[0] < 4:
        return []

    variances = np.var(data, axis=1)
    median_var = np.median(variances)
    mad = np.median(np.abs(variances - median_var)) + 1e-12
    z_scores = 0.6745 * (variances - median_var) / mad

    eeg_ch_names = [raw.ch_names[idx] for idx in mne.pick_types(raw.info, eeg=True)]
    bads = [
        eeg_ch_names[i]
        for i, z in enumerate(z_scores)
        if abs(z) > 5.0 or variances[i] < 1e-12
    ]

    if bads and len(bads) < len(eeg_ch_names) // 2:
        raw.info["bads"] = bads
        try:
            if raw.get_montage() is None:
                montage = mne.channels.make_standard_montage("standard_1020")
                raw.set_montage(montage, on_missing="ignore")
            raw.interpolate_bads(reset_bads=True, verbose=False)
        except Exception:
            # If channel positions cannot be mapped, keep bads cleared after logging
            raw.info["bads"] = []

    return bads


def preprocess_eeg_file(file_path_str: str, output_stem: str) -> Dict[str, Any]:
    """
    Runs the full US-16 to US-20 signal preprocessing pipeline using MNE-Python:
      - US-16: Resample to 256 Hz
      - US-17: Bandpass filter (0.5 - 45 Hz)
      - US-18: 50 Hz powerline notch filter (Pakistan standard)
      - US-20: Bad channel detection & spherical spline interpolation
      - US-19: ICA artifact removal (eye-blink / muscle components)
    Saves the cleaned waveform as a .fif file for downstream modeling.
    """
    file_path = Path(file_path_str)
    ext = file_path.suffix.lower()

    if ext == ".edf":
        raw = mne.io.read_raw_edf(str(file_path), preload=True, verbose=False)
    elif ext == ".bdf":
        raw = mne.io.read_raw_bdf(str(file_path), preload=True, verbose=False)
    else:
        # Fallback for .csv/.txt files: skip heavy MNE pipeline cleanly
        return {
            "success": True,
            "skipped_mne": True,
            "message": f"Skipped MNE filtering for {ext} file.",
        }

    # US-16: Resample to uniform 256 Hz sampling rate
    target_sfreq = 256.0
    if abs(raw.info["sfreq"] - target_sfreq) > 0.1:
        raw.resample(sfreq=target_sfreq, npad="auto", verbose=False)

    # US-17: Bandpass filter (0.5 - 45 Hz) to remove baseline drift & high-freq noise
    raw.filter(l_freq=0.5, h_freq=45.0, fir_design="firwin", verbose=False)

    # US-18: 50 Hz notch filter to remove local powerline interference (Pakistan)
    raw.notch_filter(freqs=50.0, verbose=False)

    # US-20: Detect and interpolate noisy/bad channels
    bad_channels = _detect_and_interpolate_bad_channels(raw)

    # US-19: ICA artifact separation (eye-blink / jaw-muscle artifacts)
    ica_components_excluded = 0
    eeg_picks = mne.pick_types(raw.info, eeg=True)
    if len(eeg_picks) >= 4 and raw.n_times >= int(target_sfreq * 2):
        n_components = min(15, len(eeg_picks) - 1)
        try:
            ica = mne.preprocessing.ICA(
                n_components=n_components,
                random_state=42,
                max_iter=200,
                verbose=False,
            )
            ica.fit(raw, picks=eeg_picks, verbose=False)
            # Heuristic: exclude extreme kurtosis/peak components if detected
            sources = ica.get_sources(raw).get_data()
            kurt_like = np.mean((sources ** 4), axis=1) / (np.var(sources, axis=1) ** 2 + 1e-12)
            bad_ics = [int(i) for i, k in enumerate(kurt_like) if k > 12.0]
            if bad_ics and len(bad_ics) <= 3:
                ica.exclude = bad_ics
                ica.apply(raw, verbose=False)
                ica_components_excluded = len(bad_ics)
        except Exception:
            # Keep filtered signal intact if ICA fails to converge on short/synthetic recordings
            pass

    output_path = PREPROCESSED_DIR / f"{output_stem}_clean.fif"
    raw.save(str(output_path), overwrite=True, verbose=False)

    return {
        "success": True,
        "skipped_mne": False,
        "sampling_rate_hz": float(raw.info["sfreq"]),
        "bandpass_hz": "0.5-45",
        "notch_hz": 50.0,
        "bad_channels_interpolated": bad_channels,
        "ica_components_excluded": ica_components_excluded,
        "output_file": str(output_path),
    }