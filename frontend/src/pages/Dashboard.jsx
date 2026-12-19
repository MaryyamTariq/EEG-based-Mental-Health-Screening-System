import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";

function Dashboard() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [licenseFile, setLicenseFile] = useState(null);
  const [eegFile, setEegFile] = useState(null);
  const [eegRecords, setEegRecords] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
  };

  const fetchData = async () => {
    try {
      setError("");
      const storedUser = localStorage.getItem("user");
      let currentUser = storedUser ? JSON.parse(storedUser) : null;

      try {
        const meRes = await API.get("/auth/me");
        if (meRes.data) {
          currentUser = meRes.data;
          localStorage.setItem("user", JSON.stringify(currentUser));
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

      // Load EEG records for Clinician and Researcher
      if (role === "clinician" || role === "researcher") {
        try {
          const eegRes = await API.get("/eeg/records");
          setEegRecords(Array.isArray(eegRes.data) ? eegRes.data : []);
        } catch {
          setEegRecords([]);
        }
      }

      // Load Registered Users for Admin ONLY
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

  const formatError = (err, fallback) => {
    const detail = err.response?.data?.detail;
    if (Array.isArray(detail)) return detail.map((d) => d.msg).join(", ");
    if (typeof detail === "object" && detail !== null) return JSON.stringify(detail);
    return detail || fallback;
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
      fetchData(); // Refresh user status banner
    } catch (err) {
      setError(formatError(err, "License upload failed. Please try again."));
    }
  };

  const handleEegUpload = async (e) => {
    e.preventDefault();
    setMessage("");
    setError("");
    if (!eegFile) {
      setError("Please select an EEG file first.");
      return;
    }

    const formData = new FormData();
    formData.append("file", eegFile);

    try {
      await API.post("/eeg/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setMessage("EEG file uploaded and anonymized successfully.");
      setEegFile(null);
      e.target.reset();
      fetchData();
    } catch (err) {
      setError(formatError(err, "EEG upload failed. Please try again."));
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
    if (normalized === "approved") {
      return { background: "#dcfce7", color: "#166534", border: "1px solid #86efac" };
    }
    if (normalized === "rejected") {
      return { background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5" };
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

  return (
    <div style={{ maxWidth: "1100px", margin: "24px auto", padding: "0 16px" }}>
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

      {/* CLINICIAN ONLY: US-02 (Hidden once Approved) & US-06 Upload Cards */}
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

          <form
            onSubmit={handleEegUpload}
            style={{
              background: "#fff",
              borderRadius: "12px",
              padding: "20px",
              boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
            }}
          >
            <h3 style={{ marginTop: 0 }}>EEG Upload &amp; Anonymization (US-06)</h3>
            <p style={{ color: "#666", fontSize: "14px" }}>
              Upload .edf, .bdf, .csv, or .txt (max 50 MB). PII is stripped automatically.
            </p>
            <input
              type="file"
              accept=".edf,.bdf,.csv,.txt"
              onChange={(e) => setEegFile(e.target.files[0])}
              style={{ width: "100%", marginBottom: "14px" }}
            />
            <button className="btn" type="submit" style={{ width: "100%" }}>
              Upload EEG File
            </button>
          </form>
        </div>
      )}

      {/* CLINICIAN & RESEARCHER: Anonymized EEG Records */}
      {(role === "clinician" || role === "researcher") && (
        <div
          style={{
            background: "#fff",
            borderRadius: "12px",
            padding: "20px",
            boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
            marginBottom: "20px",
          }}
        >
          <h3 style={{ marginTop: 0 }}>Anonymized EEG Records</h3>
          <p style={{ color: "#666", fontSize: "14px" }}>{eegRecords.length} record(s) found</p>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #e5e7eb" }}>
                  <th style={{ padding: "10px" }}>Subject ID</th>
                  <th style={{ padding: "10px" }}>Filename</th>
                  <th style={{ padding: "10px" }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {eegRecords.length === 0 ? (
                  <tr>
                    <td colSpan="3" style={{ padding: "12px", color: "#777" }}>
                      No EEG records uploaded yet.
                    </td>
                  </tr>
                ) : (
                  eegRecords.map((rec, idx) => (
                    <tr key={rec.id || idx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "10px", fontWeight: "600" }}>
                        {rec.subject_id || `SUBJ-${rec.id || idx + 1}`}
                      </td>
                      <td style={{ padding: "10px" }}>{rec.filename || rec.file_name || "N/A"}</td>
                      <td style={{ padding: "10px" }}>{rec.status || "Anonymized"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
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
    </div>
  );
}

export default Dashboard;