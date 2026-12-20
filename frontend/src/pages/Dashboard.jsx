import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import SignalPreprocessingPanel from "../components/SignalPreprocessingPanel";
import API from "../api";

function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [licenseFile, setLicenseFile] = useState(null);

  // US-07: Anonymous Patient Profile state
  const [ageGroup, setAgeGroup] = useState("18-25");
  const [biologicalSex, setBiologicalSex] = useState("Male");
  const [baselinePhq9, setBaselinePhq9] = useState("");
  const [subjectsList, setSubjectsList] = useState([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState("");

  // US-06, US-09, US-11, US-14 & US-15: EEG Batch/Single Upload + Drag & Drop + Live Progress Bar
  const [eegFiles, setEegFiles] = useState([]);
  const [batchSummary, setBatchSummary] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [riskLevel, setRiskLevel] = useState("Pending");
  const [eegNotes, setEegNotes] = useState("");
  const [eegRecords, setEegRecords] = useState([]);
  const [selectedRecordId, setSelectedRecordId] = useState(null);

  // US-08: Search & Filter state
  const [filterSubjectId, setFilterSubjectId] = useState("");
  const [filterRiskLevel, setFilterRiskLevel] = useState("");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");

  // US-09: Follow-up Timeline state
  const [activeTimeline, setActiveTimeline] = useState(null);
  const [timelineLoading, setTimelineLoading] = useState(false);

  // US-04: Admin users list
  const [usersList, setUsersList] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const ALLOWED_EEG_EXTENSIONS = [".edf", ".bdf", ".csv", ".txt"];

  const handleLogout = () => {
    localStorage.removeItem("mindpulse_token");
    localStorage.removeItem("mindpulse_user");
    navigate("/login");
  };

  const formatError = (err, fallback) => {
    const detail = err?.response?.data?.detail;
    if (Array.isArray(detail)) return detail.map((d) => d.msg).join(", ");
    if (typeof detail === "object" && detail !== null) return JSON.stringify(detail);
    return detail || fallback;
  };

  const fetchFilteredRecords = async (overrides = {}) => {
    const subId = overrides.subject_id !== undefined ? overrides.subject_id : filterSubjectId;
    const risk = overrides.risk_level !== undefined ? overrides.risk_level : filterRiskLevel;
    const start = overrides.start_date !== undefined ? overrides.start_date : filterStartDate;
    const end = overrides.end_date !== undefined ? overrides.end_date : filterEndDate;
    const params = {};
    if (subId.trim()) params.subject_id = subId.trim();
    if (risk.trim()) params.risk_level = risk.trim();
    if (start) params.start_date = `${start}T00:00:00`;
    if (end) params.end_date = `${end}T23:59:59`;
    const eegRes = await API.get("/eeg/records", { params });
    setEegRecords(Array.isArray(eegRes.data) ? eegRes.data : []);
  };

  const fetchSubjects = async () => {
    const subRes = await API.get("/eeg/subjects");
    setSubjectsList(Array.isArray(subRes.data) ? subRes.data : []);
  };

  const fetchData = async () => {
    try {
      setError("");
      const storedUser = localStorage.getItem("mindpulse_user");
      let currentUser = storedUser ? JSON.parse(storedUser) : null;
      try {
        const meRes = await API.get("/auth/me");
        if (meRes.data) {
          currentUser = meRes.data;
          localStorage.setItem("mindpulse_user", JSON.stringify(currentUser));
        }
      } catch {
        // Fallback to localStorage user if needed
      }
      if (!currentUser) {
        navigate("/login");
        return;
      }
      setUser(currentUser);
      const role = currentUser.role?.toLowerCase();
      if (role === "clinician" || role === "researcher" || role === "admin") {
        try {
          await fetchFilteredRecords();
        } catch {
          setEegRecords([]);
        }
        try {
          await fetchSubjects();
        } catch {
          setSubjectsList([]);
        }
      }
      if (role === "admin") {
        try {
          const usersRes = await API.get("/auth/admin/users");
          setUsersList(Array.isArray(usersRes.data) ? usersRes.data : []);
        } catch {
          setUsersList([]);
        }
      }
    } catch {
      setError("Failed to load dashboard data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // US-08: Live search/filter effect on filter inputs
  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(() => {
      fetchFilteredRecords().catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSubjectId, filterRiskLevel, filterStartDate, filterEndDate]);

  // US-15: Auto-polling while any record is queued or processing
  useEffect(() => {
    if (!user) return;
    const hasPendingJobs = eegRecords.some((rec) => {
      const status = (rec.processing_status || "").toLowerCase();
      return status === "queued" || status === "processing";
    });
    if (!hasPendingJobs) return;

    const interval = setInterval(() => {
      fetchFilteredRecords().catch(() => {});
    }, 3000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eegRecords, user]);

  const handleResetFilters = async () => {
    setFilterSubjectId("");
    setFilterRiskLevel("");
    setFilterStartDate("");
    setFilterEndDate("");
    try {
      await fetchFilteredRecords({
        subject_id: "",
        risk_level: "",
        start_date: "",
        end_date: "",
      });
    } catch {
      setError("Could not reset filters.");
    }
  };

  // US-07: Create Anonymous Patient Profile
  const handleCreateSubjectProfile = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    const payload = {
      age_group: ageGroup,
      biological_sex: biologicalSex,
      baseline_phq9: baselinePhq9 === "" ? null : Number(baselinePhq9),
    };
    try {
      const res = await API.post("/eeg/subjects", payload);
      const createdCode = res.data?.subject_code || "";
      setMessage(`Anonymous profile ${createdCode} created successfully.`);
      setBaselinePhq9("");
      if (createdCode) {
        setSelectedSubjectId(createdCode);
      }
      await fetchSubjects();
    } catch (err) {
      setError(formatError(err, "Failed to create anonymous patient profile."));
    }
  };

  const handleLicenseUpload = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    if (!licenseFile) {
      setError("Please select a medical license file first.");
      return;
    }
    const formData = new FormData();
    formData.append("file", licenseFile);
    try {
      await API.post("/auth/upload-license", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setMessage("Medical license uploaded successfully and sent for Admin verification.");
      setLicenseFile(null);
      e.target.reset();
      fetchData();
    } catch (err) {
      setError(formatError(err, "License upload failed. Please try again."));
    }
  };

  // US-11 & US-14: Add multiple EEG files with format/size check
  const addEegFiles = (fileList) => {
    if (!fileList || fileList.length === 0) return;
    setError("");
    setMessage("");
    setBatchSummary(null);

    const incoming = Array.from(fileList);
    const valid = [];
    const rejectedNames = [];

    incoming.forEach((file) => {
      const lowerName = file.name.toLowerCase();
      const isValidExt = ALLOWED_EEG_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
      if (!isValidExt) {
        rejectedNames.push(`${file.name} (invalid format)`);
      } else if (file.size > 50 * 1024 * 1024) {
        rejectedNames.push(`${file.name} (exceeds 50 MB)`);
      } else {
        valid.push(file);
      }
    });

    if (rejectedNames.length > 0) {
      setError(`Skipped file(s): ${rejectedNames.join(", ")}`);
    }

    if (valid.length > 0) {
      setEegFiles((prev) => {
        const existingKeys = new Set(prev.map((f) => `${f.name}-${f.size}`));
        const deduped = valid.filter((f) => !existingKeys.has(`${f.name}-${f.size}`));
        return [...prev, ...deduped];
      });
      setUploadProgress(0);
    }
  };

  const removeEegFile = (indexToRemove) => {
    setEegFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    addEegFiles(e.dataTransfer?.files);
  };

  // US-06, US-09, US-11, US-14 & US-15: Single or Batch Async EEG Upload
  const handleEegUpload = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    setBatchSummary(null);

    if (eegFiles.length === 0) {
      setError("Please drag & drop or select at least one EEG file first.");
      return;
    }

    const formData = new FormData();
    eegFiles.forEach((f) => formData.append("files", f));
    if (selectedSubjectId.trim()) {
      formData.append("subject_id", selectedSubjectId.trim().toUpperCase());
    }
    if (riskLevel) {
      formData.append("risk_level", riskLevel);
    }
    if (eegNotes.trim()) {
      formData.append("notes", eegNotes.trim());
    }

    setIsUploading(true);
    setUploadProgress(0);

    try {
      const res = await API.post("/eeg/upload-batch", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            const percentCompleted = Math.round(
              (progressEvent.loaded * 100) / progressEvent.total
            );
            setUploadProgress(percentCompleted);
          }
        },
      });
      setUploadProgress(100);
      setBatchSummary(res.data);

      const { succeeded_count = 0, failed_count = 0, total_files = 0 } = res.data || {};
      if (succeeded_count > 0 && failed_count === 0) {
        setMessage(`Upload complete: ${succeeded_count}/${total_files} EEG file(s) queued for background processing.`);
      } else if (succeeded_count > 0 && failed_count > 0) {
        setMessage(`Partial queue: ${succeeded_count} queued, ${failed_count} failed. See summary below.`);
      } else {
        setError(`Batch upload failed: ${failed_count}/${total_files} file(s) rejected. See summary below.`);
      }

      setEegFiles([]);
      setEegNotes("");
      e.target.reset();
      await Promise.all([fetchFilteredRecords(), fetchSubjects()]);

      const activeCode = activeTimeline?.subject?.subject_code;
      if (activeCode && res.data?.uploaded_records?.some((r) => r.subject_id === activeCode)) {
        await handleViewTimeline(activeCode);
      }
    } catch (err) {
      setUploadProgress(0);
      setError(formatError(err, "Batch EEG upload failed. Please try again."));
    } finally {
      setIsUploading(false);
    }
  };

  // US-09: View Longitudinal Follow-Up Timeline
  const handleViewTimeline = async (subjectCode) => {
    if (!subjectCode) return;
    setError("");
    setTimelineLoading(true);
    try {
      const res = await API.get(`/eeg/subjects/${encodeURIComponent(subjectCode)}/timeline`);
      setActiveTimeline(res.data);
    } catch (err) {
      setError(formatError(err, `Could not load timeline for ${subjectCode}.`));
    } finally {
      setTimelineLoading(false);
    }
  };

  // US-10: Archive Subject & Linked Records with Confirmation Prompt
  const handleArchiveSubject = async (subjectCode) => {
    setMessage("");
    setError("");
    const confirmed = window.confirm(
      `Are you sure you want to ARCHIVE ${subjectCode} and its linked EEG records?`
    );
    if (!confirmed) return;
    try {
      const res = await API.patch(
        `/eeg/subjects/${encodeURIComponent(subjectCode)}/archive`,
        null,
        { params: { confirm: true } }
      );
      setMessage(res.data?.message || `${subjectCode} archived.`);
      if (activeTimeline?.subject?.subject_code === subjectCode) {
        setActiveTimeline(null);
      }
      if (selectedSubjectId === subjectCode) {
        setSelectedSubjectId("");
      }
      await Promise.all([fetchFilteredRecords(), fetchSubjects()]);
    } catch (err) {
      setError(formatError(err, `Failed to archive ${subjectCode}.`));
    }
  };

  // US-10: Permanently Delete Subject & Linked Records with Confirmation Prompt
  const handlePermanentDeleteSubject = async (subjectCode) => {
    setMessage("");
    setError("");
    const confirmed = window.confirm(
      `WARNING: Permanently delete ${subjectCode}, all EEG sessions, and stored files? This action cannot be undone.`
    );
    if (!confirmed) return;
    try {
      const res = await API.delete(`/eeg/subjects/${encodeURIComponent(subjectCode)}`, {
        params: { confirm: true },
      });
      setMessage(res.data?.message || `${subjectCode} permanently deleted.`);
      if (activeTimeline?.subject?.subject_code === subjectCode) {
        setActiveTimeline(null);
      }
      if (selectedSubjectId === subjectCode) {
        setSelectedSubjectId("");
      }
      await Promise.all([fetchFilteredRecords(), fetchSubjects()]);
    } catch (err) {
      setError(formatError(err, `Failed to permanently delete ${subjectCode}.`));
    }
  };

  const handleVerification = async (targetUser, status) => {
    setMessage("");
    setError("");
    try {
      await API.patch(`/auth/admin/users/${targetUser.id}/verify`, { status });
      setMessage(
        `${targetUser.full_name || targetUser.email} has been ${status.toLowerCase()}.`
      );
      setUsersList((prev) =>
        prev.map((u) =>
          u.id === targetUser.id ? { ...u, verification_status: status } : u
        )
      );
    } catch (err) {
      setError(formatError(err, `Could not update user status to ${status}.`));
    }
  };

  const getStatusBadgeStyle = (status) => {
    const normalized = (status || "Pending").toLowerCase();
    if (normalized === "approved" || normalized === "low" || normalized === "completed") {
      return { background: "#dcfce7", color: "#166534", border: "1px solid #86efac" };
    }
    if (normalized === "rejected" || normalized === "high" || normalized === "failed") {
      return { background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5" };
    }
    if (normalized === "moderate" || normalized === "processing") {
      return { background: "#e0f2fe", color: "#075985", border: "1px solid #7dd3fc" };
    }
    return { background: "#fef9c3", color: "#854d0e", border: "1px solid #fde047" };
  };

  if (loading) {
  return (
    <div className="auth-container">
      <div className="auth-card">
        <p>Loading MindPulse Dashboard...</p>
      </div>
    </div>
  );
}

  const role = user?.role?.toLowerCase();
  const doctorStatus = user?.verification_status || "Pending";
  const canManageRecords = role === "clinician" || role === "admin";
  const isPolling = eegRecords.some((rec) => {
    const status = (rec.processing_status || "").toLowerCase();
    return status === "queued" || status === "processing";
  });

  return (
    <div style={{ maxWidth: "1150px", margin: "24px auto", padding: "0 16px" }}>
      {/* Header */}
      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          padding: "20px 24px",
          marginBottom: "20px",
          boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <h1 style={{ margin: 0, color: "#0077cc", fontSize: "24px" }}>MindPulse Dashboard</h1>
          <p style={{ margin: "4px 0 0", color: "#555" }}>
            Welcome, {user?.full_name || user?.email}
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span
            style={{
              background: "#e0f2fe",
              color: "#0369a1",
              padding: "6px 12px",
              borderRadius: "999px",
              fontSize: "12px",
              fontWeight: "600",
              textTransform: "uppercase",
            }}
          >
            {role}
          </span>
          <button
            onClick={handleLogout}
            style={{
              background: "#ef4444",
              color: "#fff",
              border: "none",
              padding: "8px 16px",
              borderRadius: "8px",
              cursor: "pointer",
              fontWeight: "600",
            }}
          >
            Logout
          </button>
        </div>
      </div>

      {/* CLINICIAN: License Verification Status Banner */}
      {role === "clinician" && (
        <div
          style={{
            ...getStatusBadgeStyle(doctorStatus),
            padding: "14px 18px",
            borderRadius: "10px",
            marginBottom: "18px",
            fontWeight: "600",
            fontSize: "14px",
          }}
        >
          {doctorStatus.toLowerCase() === "approved" &&
            "Your medical license has been approved by the Admin. Your account is verified."}
          {doctorStatus.toLowerCase() === "rejected" &&
            "Your medical license was rejected by the Admin. Please upload a valid license file again."}
          {doctorStatus.toLowerCase() !== "approved" &&
            doctorStatus.toLowerCase() !== "rejected" &&
            "Your medical license verification status is Pending. Waiting for Admin approval."}
        </div>
      )}

      {/* Action Feedback Messages */}
      {message && (
        <div
          style={{
            background: "#dcfce7",
            color: "#166534",
            padding: "12px 16px",
            borderRadius: "8px",
            marginBottom: "16px",
          }}
        >
          {message}
        </div>
      )}
      {error && (
        <div
          style={{
            background: "#fee2e2",
            color: "#991b1b",
            padding: "12px 16px",
            borderRadius: "8px",
            marginBottom: "16px",
          }}
        >
          {error}
        </div>
      )}

      {/* CLINICIAN: US-02 License, US-07 Anonymous Profile & US-06/US-09/US-11/US-14/US-15 EEG Upload */}
      {role === "clinician" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "20px",
            marginBottom: "20px",
          }}
        >
          {doctorStatus.toLowerCase() !== "approved" && (
            <form
              onSubmit={handleLicenseUpload}
              style={{
                background: "#fff",
                borderRadius: "12px",
                padding: "20px",
                boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
              }}
            >
              <h3 style={{ marginTop: 0 }}>Medical License Upload (US-02)</h3>
              <p style={{ color: "#666", fontSize: "14px" }}>
                Upload .pdf, .png, .jpg, or .jpeg (max 5 MB) for Admin verification.
              </p>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                onChange={(e) => setLicenseFile(e.target.files[0])}
                style={{ width: "100%", marginBottom: "14px" }}
              />
              <button className="btn" type="submit" style={{ width: "100%" }}>
                Upload License
              </button>
            </form>
          )}

          {/* US-07: Anonymous Patient Profile Form */}
          <form
            onSubmit={handleCreateSubjectProfile}
            style={{
              background: "#fff",
              borderRadius: "12px",
              padding: "20px",
              boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
            }}
          >
            <h3 style={{ marginTop: 0 }}>Anonymous Patient Profile (US-07)</h3>
            <p style={{ color: "#666", fontSize: "14px" }}>
              Create an anonymized profile linked to a generated SUBJ-ID (no PII stored).
            </p>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "4px" }}>
              Age Group
            </label>
            <select
              value={ageGroup}
              onChange={(e) => setAgeGroup(e.target.value)}
              style={{ width: "100%", padding: "8px", marginBottom: "10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            >
              <option value="18-25">18-25</option>
              <option value="26-35">26-35</option>
              <option value="36-45">36-45</option>
              <option value="46-60">46-60</option>
              <option value="60+">60+</option>
            </select>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "4px" }}>
              Biological Sex
            </label>
            <select
              value={biologicalSex}
              onChange={(e) => setBiologicalSex(e.target.value)}
              style={{ width: "100%", padding: "8px", marginBottom: "10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "4px" }}>
              Baseline PHQ-9 Score (Optional, 0–27)
            </label>
            <input
              type="number"
              min="0"
              max="27"
              placeholder="e.g., 12"
              value={baselinePhq9}
              onChange={(e) => setBaselinePhq9(e.target.value)}
              style={{ width: "100%", padding: "8px", marginBottom: "14px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
            />
            <button className="btn" type="submit" style={{ width: "100%" }}>
              Generate Anonymous SUBJ-ID
            </button>
          </form>

          {/* US-06, US-09, US-11, US-14 & US-15: EEG Batch Upload */}
          <form
            onSubmit={handleEegUpload}
            style={{
              background: "#fff",
              borderRadius: "12px",
              padding: "20px",
              boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
            }}
          >
            <h3 style={{ marginTop: 0 }}>EEG Batch Upload (US-11, US-14, US-15)</h3>
            <p style={{ color: "#666", fontSize: "14px" }}>
              Drag & drop one or multiple .edf/.bdf files. Validation runs asynchronously in the background.
            </p>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "4px" }}>
              Subject ID (Optional — leave blank for auto SUBJ-ID)
            </label>
            <input
              type="text"
              list="subject-code-options"
              placeholder="e.g., SUBJ-1026"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
              style={{ width: "100%", padding: "8px", marginBottom: "10px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
            />
            <datalist id="subject-code-options">
              {subjectsList.map((s) => (
                <option key={s.id} value={s.subject_code}>
                  {`${s.subject_code} (${s.age_group}, ${s.biological_sex})`}
                </option>
              ))}
            </datalist>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "4px" }}>
              Initial Screening Risk Tag
            </label>
            <select
              value={riskLevel}
              onChange={(e) => setRiskLevel(e.target.value)}
              style={{ width: "100%", padding: "8px", marginBottom: "10px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            >
              <option value="Pending">Pending</option>
              <option value="Low">Low</option>
              <option value="Moderate">Moderate</option>
              <option value="High">High</option>
            </select>
            <label style={{ display: "block", fontSize: "13px", fontWeight: "600", marginBottom: "4px" }}>
              Session Notes (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g., Batch screening upload"
              value={eegNotes}
              onChange={(e) => setEegNotes(e.target.value)}
              style={{ width: "100%", padding: "8px", marginBottom: "12px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
            />

            {/* US-11 & US-14: Multi-File Drag & Drop Area */}
            <label
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              style={{
                display: "block",
                border: isDragging ? "2px dashed #0077cc" : "2px dashed #94a3b8",
                background: isDragging ? "#e0f2fe" : "#f8fafc",
                borderRadius: "10px",
                padding: "16px",
                textAlign: "center",
                cursor: "pointer",
                marginBottom: "12px",
                transition: "all 0.2s ease",
              }}
            >
              <input
                type="file"
                multiple
                accept=".edf,.bdf,.csv,.txt"
                onChange={(e) => addEegFiles(e.target.files)}
                style={{ display: "none" }}
              />
              <div style={{ fontSize: "13px", color: "#475569" }}>
                <strong>Drag & drop EEG file(s) here</strong>
                <div style={{ marginTop: "4px" }}>
                  or click to browse multiple (.edf, .bdf, .csv, .txt)
                </div>
              </div>
            </label>

            {/* US-14: Selected Files Preview List */}
            {eegFiles.length > 0 && (
              <div
                style={{
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: "8px",
                  padding: "8px 10px",
                  marginBottom: "12px",
                  maxHeight: "140px",
                  overflowY: "auto",
                }}
              >
                <div style={{ fontSize: "12px", fontWeight: "600", marginBottom: "6px", color: "#334155" }}>
                  {eegFiles.length} file(s) selected:
                </div>
                {eegFiles.map((file, idx) => (
                  <div
                    key={`${file.name}-${idx}`}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      fontSize: "12px",
                      padding: "4px 0",
                      borderBottom: idx < eegFiles.length - 1 ? "1px solid #e2e8f0" : "none",
                    }}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "75%" }}>
                      {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                    </span>
                    <button
                      type="button"
                      onClick={() => removeEegFile(idx)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#dc2626",
                        fontWeight: "bold",
                        cursor: "pointer",
                        fontSize: "14px",
                      }}
                      title="Remove file"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* US-11: Live Upload Progress Bar */}
            {(isUploading || uploadProgress > 0) && (
              <div style={{ marginBottom: "12px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: "12px",
                    fontWeight: "600",
                    marginBottom: "4px",
                    color: "#0369a1",
                  }}
                >
                  <span>{isUploading ? "Uploading Batch..." : "Upload Complete"}</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div
                  style={{
                    width: "100%",
                    height: "8px",
                    background: "#e2e8f0",
                    borderRadius: "999px",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${uploadProgress}%`,
                      height: "100%",
                      background: uploadProgress === 100 ? "#16a34a" : "#0077cc",
                      transition: "width 0.2s ease",
                    }}
                  />
                </div>
              </div>
            )}

            <button
              className="btn"
              type="submit"
              disabled={isUploading}
              style={{ width: "100%", opacity: isUploading ? 0.7 : 1 }}
            >
              {isUploading
                ? `Uploading (${uploadProgress}%)...`
                : `Upload ${eegFiles.length > 1 ? `${eegFiles.length} EEG Files` : "EEG File"}`}
            </button>

            {/* US-14: Batch Results Summary Box */}
            {batchSummary && (
              <div
                style={{
                  marginTop: "12px",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  background: "#f8fafc",
                  border: "1px solid #cbd5e1",
                  fontSize: "12px",
                }}
              >
                <div style={{ fontWeight: "600", marginBottom: "4px", color: "#0f172a" }}>
                  Batch Summary: {batchSummary.succeeded_count} queued, {batchSummary.failed_count} failed
                </div>
                {batchSummary.failed_files?.length > 0 && (
                  <ul style={{ margin: "6px 0 0", paddingLeft: "16px", color: "#991b1b" }}>
                    {batchSummary.failed_files.map((item, idx) => (
                      <li key={idx}>
                        <strong>{item.filename}:</strong> {item.error}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </form>
        </div>
      )}

      {/* US-08, US-09, US-10 & US-15: Search, Filter, Records Table, Timeline & Processing Status */}
      {(role === "clinician" || role === "researcher" || role === "admin") && (
        <div
          style={{
            background: "#fff",
            borderRadius: "12px",
            padding: "20px",
            boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
            marginBottom: "20px",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
            <h3 style={{ marginTop: 0 }}>Anonymized EEG Screenings (US-08, US-09, US-10, US-15)</h3>
            {isPolling && (
              <span style={{ fontSize: "12px", fontWeight: "600", color: "#0369a1" }}>
                Auto-refreshing background jobs...
              </span>
            )}
          </div>

          {/* US-08: Search & Filter Controls */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              gap: "10px",
              marginBottom: "14px",
              alignItems: "end",
            }}
          >
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "4px" }}>
                Search Subject ID
              </label>
              <input
                type="text"
                placeholder="e.g., SUBJ-1026"
                value={filterSubjectId}
                onChange={(e) => setFilterSubjectId(e.target.value)}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "4px" }}>
                Risk Level
              </label>
              <select
                value={filterRiskLevel}
                onChange={(e) => setFilterRiskLevel(e.target.value)}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              >
                <option value="">All Risk Levels</option>
                <option value="Pending">Pending</option>
                <option value="Low">Low</option>
                <option value="Moderate">Moderate</option>
                <option value="High">High</option>
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "4px" }}>
                From Date
              </label>
              <input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "12px", fontWeight: "600", marginBottom: "4px" }}>
                To Date
              </label>
              <input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                style={{ width: "100%", padding: "8px", borderRadius: "6px", border: "1px solid #cbd5e1", boxSizing: "border-box" }}
              />
            </div>
            <div>
              <button
                type="button"
                onClick={handleResetFilters}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "6px",
                  border: "1px solid #cbd5e1",
                  background: "#f8fafc",
                  cursor: "pointer",
                  fontWeight: "600",
                }}
              >
                Reset Filters
              </button>
            </div>
          </div>
          <p style={{ color: "#666", fontSize: "14px" }}>{eegRecords.length} record(s) found</p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "10px" }}>Subject ID</th>
                  <th style={{ padding: "10px" }}>Session</th>
                  <th style={{ padding: "10px" }}>Risk Level</th>
                  <th style={{ padding: "10px" }}>Processing (US-15)</th>
                  <th style={{ padding: "10px" }}>Sanitized File</th>
                  <th style={{ padding: "10px" }}>Status</th>
                  <th style={{ padding: "10px" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {eegRecords.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ padding: "12px", color: "#777" }}>
                      No matching EEG records found.
                    </td>
                  </tr>
                ) : (
                  eegRecords.map((rec, idx) => (
                    <tr key={rec.id || idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "10px", fontWeight: "600" }}>{rec.subject_id}</td>
                      <td style={{ padding: "10px" }}>#{rec.session_number || 1}</td>
                      <td style={{ padding: "10px" }}>
                        <span
                          style={{
                            ...getStatusBadgeStyle(rec.risk_level),
                            padding: "4px 10px",
                            borderRadius: "999px",
                            fontSize: "12px",
                            fontWeight: "600",
                            display: "inline-block",
                          }}
                        >
                          {rec.risk_level || "Pending"}
                        </span>
                      </td>
                      <td style={{ padding: "10px" }}>
                        <span
                          title={rec.processing_error || ""}
                          style={{
                            ...getStatusBadgeStyle(rec.processing_status || "queued"),
                            padding: "4px 10px",
                            borderRadius: "999px",
                            fontSize: "12px",
                            fontWeight: "600",
                            display: "inline-block",
                            textTransform: "capitalize",
                          }}
                        >
                          {rec.processing_status || "queued"}
                        </span>
                        {rec.processing_error && (
                          <div style={{ fontSize: "11px", color: "#991b1b", marginTop: "4px" }}>
                            {rec.processing_error}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: "10px" }}>
                        {rec.sanitized_filename || rec.filename || "N/A"}
                      </td>
                      <td style={{ padding: "10px" }}>
                        {rec.is_archived ? "Archived" : rec.anonymization_status || "Anonymized"}
                      </td>
                      <td style={{ padding: "10px", display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          onClick={() => handleViewTimeline(rec.subject_id)}
                          style={{
                            background: "#0284c7",
                            color: "#fff",
                            border: "none",
                            padding: "6px 10px",
                            borderRadius: "6px",
                            cursor: "pointer",
                            fontSize: "12px",
                            fontWeight: "600",
                          }}
                        >
                          Timeline
                        </button>
                        {canManageRecords && (
                          <>
                            <button
                              type="button"
                              disabled={Boolean(rec.is_archived)}
                              onClick={() => handleArchiveSubject(rec.subject_id)}
                              style={{
                                background: rec.is_archived ? "#cbd5e1" : "#f59e0b",
                                color: "#fff",
                                border: "none",
                                padding: "6px 10px",
                                borderRadius: "6px",
                                cursor: rec.is_archived ? "not-allowed" : "pointer",
                                fontSize: "12px",
                                fontWeight: "600",
                              }}
                            >
                              {rec.is_archived ? "Archived" : "Archive"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePermanentDeleteSubject(rec.subject_id)}
                              style={{
                                background: "#dc2626",
                                color: "#fff",
                                border: "none",
                                padding: "6px 10px",
                                borderRadius: "6px",
                                cursor: "pointer",
                                fontSize: "12px",
                                fontWeight: "600",
                              }}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* US-09: Longitudinal Follow-Up Timeline Panel */}
          {timelineLoading && <p style={{ marginTop: "14px", color: "#555" }}>Loading timeline...</p>}
          {activeTimeline && !timelineLoading && (
            <div
              style={{
                marginTop: "18px",
                padding: "16px",
                borderRadius: "10px",
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                <div>
                  <h4 style={{ margin: 0 }}>
                    Follow-Up Timeline — {activeTimeline.subject?.subject_code} (
                    {activeTimeline.total_sessions} session
                    {activeTimeline.total_sessions !== 1 ? "s" : ""})
                  </h4>
                  <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#475569" }}>
                    Age Group: <strong>{activeTimeline.subject?.age_group}</strong> | Sex:{" "}
                    <strong>{activeTimeline.subject?.biological_sex}</strong> | Baseline PHQ-9:{" "}
                    <strong>{activeTimeline.subject?.baseline_phq9 ?? "N/A"}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTimeline(null)}
                  style={{
                    background: "#64748b",
                    color: "#fff",
                    border: "none",
                    padding: "6px 12px",
                    borderRadius: "6px",
                    cursor: "pointer",
                    fontSize: "12px",
                  }}
                >
                  Close
                </button>
              </div>
              <div style={{ marginTop: "12px", display: "grid", gap: "8px" }}>
                {(activeTimeline.timeline || []).map((item) => (
                  <div
                    key={item.id}
                    style={{
                      background: "#fff",
                      padding: "10px 14px",
                      borderRadius: "8px",
                      border: "1px solid #e2e8f0",
                      display: "flex",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <div>
                      <strong>Session #{item.session_number}</strong> —{" "}
                      <span>{item.sanitized_filename}</span>
                      {item.notes && (
                        <div style={{ fontSize: "12px", color: "#475569", marginTop: "2px" }}>
                          Notes: {item.notes}
                        </div>
                      )}
                      {item.processing_error && (
                        <div style={{ fontSize: "12px", color: "#991b1b", marginTop: "2px" }}>
                          Error: {item.processing_error}
                        </div>
                      )}
                    </div>
                    <div style={{ fontSize: "12px", color: "#475569", textAlign: "right" }}>
                      <div>
                        Risk: <strong>{item.risk_level}</strong> | Processing:{" "}
                        <strong style={{ textTransform: "capitalize" }}>
                          {item.processing_status || "queued"}
                        </strong>
                      </div>
                      <div>{new Date(item.created_at).toLocaleString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ADMIN ONLY: Registered Users & License Approval Panel (US-04) */}
      {role === "admin" && (
        <div
          style={{
            background: "#fff",
            borderRadius: "12px",
            padding: "20px",
            boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Admin Panel — Registered Users (US-04)</h3>
          <p style={{ color: "#666", fontSize: "14px" }}>
            Visible only to Admin accounts ({usersList.length} user{usersList.length !== 1 ? "s" : ""})
          </p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "10px" }}>Name</th>
                  <th style={{ padding: "10px" }}>Email</th>
                  <th style={{ padding: "10px" }}>Role</th>
                  <th style={{ padding: "10px" }}>Status</th>
                  <th style={{ padding: "10px" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {usersList.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ padding: "12px", color: "#777" }}>
                      No registered users found.
                    </td>
                  </tr>
                ) : (
                  usersList.map((u) => {
                    const status = u.verification_status || "Pending";
                    const isApproved = status.toLowerCase() === "approved";
                    const isRejected = status.toLowerCase() === "rejected";
                    const isFinal = isApproved || isRejected;
                    return (
                      <tr key={u.id || u.email} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "10px", fontWeight: "600" }}>
                          {u.full_name || "N/A"}
                        </td>
                        <td style={{ padding: "10px" }}>{u.email}</td>
                        <td style={{ padding: "10px", textTransform: "capitalize" }}>{u.role}</td>
                        <td style={{ padding: "10px" }}>
                          <span
                            style={{
                              ...getStatusBadgeStyle(status),
                              padding: "4px 10px",
                              borderRadius: "999px",
                              fontSize: "12px",
                              fontWeight: "600",
                              display: "inline-block",
                            }}
                          >
                            {status}
                          </span>
                        </td>
                        <td style={{ padding: "10px", display: "flex", gap: "8px" }}>
                          {u.role?.toLowerCase() === "clinician" ? (
                            <>
                              <button
                                disabled={isFinal}
                                onClick={() => handleVerification(u, "Approved")}
                                style={{
                                  background: isApproved ? "#16a34a" : isFinal ? "#d1d5db" : "#16a34a",
                                  color: "#fff",
                                  border: "none",
                                  padding: "6px 12px",
                                  borderRadius: "6px",
                                  cursor: isFinal ? "not-allowed" : "pointer",
                                  fontSize: "12px",
                                  fontWeight: "600",
                                  opacity: isFinal && !isApproved ? 0.6 : 1,
                                }}
                              >
                                {isApproved ? "Approved" : "Approve"}
                              </button>
                              <button
                                disabled={isFinal}
                                onClick={() => handleVerification(u, "Rejected")}
                                style={{
                                  background: isRejected ? "#dc2626" : isFinal ? "#d1d5db" : "#dc2626",
                                  color: "#fff",
                                  border: "none",
                                  padding: "6px 12px",
                                  borderRadius: "6px",
                                  cursor: isFinal ? "not-allowed" : "pointer",
                                  fontSize: "12px",
                                  fontWeight: "600",
                                  opacity: isFinal && !isRejected ? 0.6 : 1,
                                }}
                              >
                                {isRejected ? "Rejected" : "Reject"}
                              </button>
                            </>
                          ) : (
                            <span style={{ color: "#888", fontSize: "12px" }}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* US-16 to US-20: Signal Preprocessing & Noise Filtering Panel */}
      {(role === "clinician" || role === "researcher" || role === "admin") && (
        <div
          style={{
            background: "#fff",
            borderRadius: "12px",
            padding: "20px",
            boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
            marginBottom: "20px",
          }}
        >
          <div style={{ marginBottom: "12px" }}>
            <label
              style={{
                fontSize: "14px",
                fontWeight: "600",
                marginRight: "10px",
                color: "#0f172a",
              }}
            >
              Select EEG Record for Preprocessing:
            </label>
            <select
              value={selectedRecordId || ""}
              onChange={(e) =>
                setSelectedRecordId(e.target.value ? Number(e.target.value) : null)
              }
              style={{
                padding: "8px 12px",
                borderRadius: "6px",
                border: "1px solid #cbd5e1",
                minWidth: "260px",
              }}
            >
              <option value="">-- Select an uploaded EEG Record --</option>
              {eegRecords.map((rec) => (
                <option key={rec.id} value={rec.id}>
                  ID #{rec.id} — {rec.subject_code || rec.subject_id} (
                  {rec.original_filename || rec.sanitized_filename})
                </option>
              ))}
            </select>
          </div>

          <SignalPreprocessingPanel
            recordId={selectedRecordId}
            token={localStorage.getItem("mindpulse_token")}
          />
        </div>
      )}
    </div>
  );
}

export default Dashboard;