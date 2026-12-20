import React, { useState } from "react";

const API_BASE = "http://127.0.0.1:8000";

const PIPELINE_STEPS = [
  {
    id: "US-16",
    title: "Resampling (256 Hz)",
    desc: "Uniform sampling rate alignment for model input",
    endpoint: "resample",
  },
  {
    id: "US-17",
    title: "Bandpass Filter (0.5–45 Hz)",
    desc: "Eliminates slow baseline drift & high-frequency noise",
    endpoint: "bandpass",
  },
  {
    id: "US-18",
    title: "50 Hz Notch Filter",
    desc: "Removes local Pakistan powerline electrical hum",
    endpoint: "notch",
  },
  {
    id: "US-19",
    title: "ICA Artifact Removal",
    desc: "Separates eye-blink & jaw-muscle artifacts",
    endpoint: "ica",
  },
  {
    id: "US-20",
    title: "Bad Channel Interpolation",
    desc: "Statistical variance detection & spherical spline reconstruction",
    endpoint: "interpolate-bads",
  },
];

export default function SignalPreprocessingPanel({ recordId, token }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const handleRunFullPipeline = async () => {
    if (!recordId) {
      setError("Pehle koi EEG record select karein.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const res = await fetch(
        `${API_BASE}/preprocessing/records/${recordId}/run-all`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "Preprocessing failed.");
      }

      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.card}>
      <div style={styles.header}>
        <div>
          <h3 style={styles.heading}>
            Signal Preprocessing & Noise Filtering (US-16 to US-20)
          </h3>
          <p style={styles.subtext}>
            Selected Record ID: <strong>{recordId || "None"}</strong>
          </p>
        </div>

        <button
          onClick={handleRunFullPipeline}
          disabled={loading || !recordId}
          style={{
            ...styles.button,
            opacity: loading || !recordId ? 0.6 : 1,
          }}
        >
          {loading ? "Running MNE Pipeline..." : "Run Full Pipeline (US-16–20)"}
        </button>
      </div>

      <div style={styles.grid}>
        {PIPELINE_STEPS.map((step) => (
          <div key={step.id} style={styles.stepBox}>
            <div style={styles.badge}>{step.id}</div>
            <div style={styles.stepTitle}>{step.title}</div>
            <div style={styles.stepDesc}>{step.desc}</div>
            <div style={styles.status}>
              {result ? "Completed" : loading ? "Processing..." : "Ready"}
            </div>
          </div>
        ))}
      </div>

      {error && <div style={styles.errorBox}>{error}</div>}

      {result && (
        <div style={styles.resultBox}>
          <strong>Pipeline Completed!</strong>
          <div>Subject: {result.subject_code}</div>
          <div>
            Sampling Rate: {result.details?.sampling_rate_hz ?? 256} Hz |
            Bandpass: {result.details?.bandpass_hz ?? "0.5-45"} Hz | Notch:{" "}
            {result.details?.notch_hz ?? 50} Hz
          </div>
          <div>
            Bad Channels Interpolated:{" "}
            {result.details?.bad_channels_interpolated?.length || 0} | ICA
            Components Removed:{" "}
            {result.details?.ica_components_excluded ?? 0}
          </div>
          {result.details?.output_file && (
            <div>Saved File: {result.details.output_file}</div>
          )}
        </div>
      )}
    </div>
  );
}

const styles = {
  card: {
    border: "1px solid #d1d5db",
    borderRadius: "10px",
    padding: "16px",
    marginTop: "20px",
    backgroundColor: "#ffffff",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "14px",
    flexWrap: "wrap",
    gap: "10px",
  },
  heading: { margin: 0, fontSize: "18px", color: "#111827" },
  subtext: { margin: "4px 0 0", fontSize: "13px", color: "#4b5563" },
  button: {
    backgroundColor: "#2563eb",
    color: "#ffffff",
    border: "none",
    padding: "10px 16px",
    borderRadius: "6px",
    cursor: "pointer",
    fontWeight: "600",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
    gap: "12px",
  },
  stepBox: {
    border: "1px solid #e5e7eb",
    borderRadius: "8px",
    padding: "12px",
    backgroundColor: "#f9fafb",
  },
  badge: {
    display: "inline-block",
    fontSize: "11px",
    fontWeight: "700",
    color: "#1d4ed8",
    backgroundColor: "#dbeafe",
    padding: "2px 8px",
    borderRadius: "999px",
    marginBottom: "6px",
  },
  stepTitle: { fontWeight: "600", fontSize: "14px", marginBottom: "4px" },
  stepDesc: { fontSize: "12px", color: "#6b7280", marginBottom: "8px" },
  status: { fontSize: "12px", fontWeight: "600", color: "#059669" },
  errorBox: {
    marginTop: "12px",
    padding: "10px",
    borderRadius: "6px",
    backgroundColor: "#fee2e2",
    color: "#991b1b",
    fontSize: "13px",
  },
  resultBox: {
    marginTop: "12px",
    padding: "12px",
    borderRadius: "6px",
    backgroundColor: "#ecfdf5",
    color: "#065f46",
    fontSize: "13px",
    lineHeight: "1.6",
  },
};