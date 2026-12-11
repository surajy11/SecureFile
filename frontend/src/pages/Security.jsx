
import { useEffect, useState } from "react";
import api from "../services/api";

export default function Security() {
    const [summary, setSummary] = useState({});
    const [logs, setLogs] = useState([]);
    const [alerts, setAlerts] = useState([]);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    const loadSecurityData = async () => {
        try {
            setError("");

            const [summaryRes, logsRes, alertsRes] =
                await Promise.all([
                    api.get("/security/summary"),
                    api.get("/security/logs"),
                    api.get("/security/alerts")
                ]);

            setSummary(summaryRes.data.summary);
            setLogs(logsRes.data.logs);
            setAlerts(alertsRes.data.alerts);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Could not load security dashboard"
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadSecurityData();
    }, []);

    const cardStyle = {
        background: "var(--surface)",
        color: "var(--text)",
        border: "1px solid var(--border)",
        borderRadius: "var(--r)",
        padding: "20px"
    };

    const gridStyle = {
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
        gap: "14px",
        margin: "20px 0"
    };

    const dateFormat = (date) =>
        new Date(date).toLocaleString();

    const severityColor = (severity) => {
        if (severity === "high" || severity === "critical") {
            return "#dc2626";
        }

        if (severity === "medium") {
            return "#d97706";
        }

        return "#2563eb";
    };

    if (loading) {
        return <p>Loading security dashboard...</p>;
    }

    return (
        <div style={{
            maxWidth: "1100px",
            margin: "30px auto",
            padding: "20px"
        }}>
            <h1>SecureFile Security Dashboard</h1>

            <p>
                Monitor system activity and detected security threats.
            </p>

            {error && (
                <p style={{ color: "var(--danger)" }}>{error}</p>
            )}

            <button
                onClick={loadSecurityData}
                style={{
                    padding: "10px 16px",
                    cursor: "pointer"
                }}
            >
                Refresh Dashboard
            </button>

            <h2>Security Statistics</h2>

            <div style={gridStyle}>
                {[
                    ["Total Events", summary.totalEvents],
                    ["Successful Logins", summary.successfulLogins],
                    ["Failed Logins", summary.failedLogins],
                    ["File Uploads", summary.totalUploads],
                    ["File Downloads", summary.totalDownloads],
                    ["Security Alerts", summary.totalAlerts],
                    ["High/Critical Alerts", summary.highAlerts]
                ].map(([label, value]) => (
                    <div key={label} style={cardStyle}>
                        <h3>{value ?? 0}</h3>
                        <p>{label}</p>
                    </div>
                ))}
            </div>

            <h2>Security Alerts</h2>

            {alerts.length === 0 && (
                <p>No security threats detected.</p>
            )}

            {alerts.map((alert) => (
                <div
                    key={alert._id}
                    style={{
                        ...cardStyle,
                        marginBottom: "12px",
                        borderLeft: `5px solid ${severityColor(alert.severity)}`
                    }}
                >
                    <h3>{alert.action}</h3>

                    <p>{alert.message}</p>

                    <p>
                        Severity: <strong>{alert.severity}</strong>
                    </p>

                    <p>IP: {alert.ip}</p>

                    <small>{dateFormat(alert.createdAt)}</small>
                </div>
            ))}

            <h2>Recent Audit Logs</h2>

            <div style={{ overflowX: "auto" }}>
                <table style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    background: "var(--surface)",
                    color: "var(--text)"
                }}>
                    <thead>
                        <tr>
                            {[
                                "Action",
                                "User",
                                "IP Address",
                                "Status",
                                "Time"
                            ].map((heading) => (
                                <th
                                    key={heading}
                                    style={{
                                        border: "1px solid var(--border)",
                                        padding: "10px",
                                        textAlign: "left"
                                    }}
                                >
                                    {heading}
                                </th>
                            ))}
                        </tr>
                    </thead>

                    <tbody>
                        {logs.map((log) => (
                            <tr key={log._id}>
                                <td>{log.action}</td>

                                <td>
                                    {log.actorId?.email || "Unknown"}
                                </td>

                                <td>{log.ip}</td>

                                <td>
                                    {log.success
                                        ? "Success"
                                        : "Failed"}
                                </td>

                                <td>{dateFormat(log.createdAt)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
