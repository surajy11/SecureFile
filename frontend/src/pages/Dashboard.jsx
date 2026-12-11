import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

const Dashboard = () => {
    const { user } = useAuth();
    const navigate = useNavigate();

    return (
        <div className="content-page">
            <h1>Welcome, {user?.name}!</h1>

            <p className="muted">
                You are successfully logged in to SecureFile.
            </p>

            {/* ACCOUNT INFORMATION */}
            <div className="dashboard-card">
                <h3>Account Information</h3>

                <p>
                    <strong>Name:</strong> {user?.name}
                </p>

                <p>
                    <strong>Email:</strong> {user?.email}
                </p>

                <p>
                    <strong>Role:</strong> {user?.role}
                </p>

                <p>
                    <strong>Security:</strong> Authenticated
                </p>
            </div>

            {/* P2P TRANSFER */}
            <div className="dashboard-card">
                <h3>Instant Transfer</h3>

                <p>
                    Send files of any size directly to another device. Nothing
                    is stored on the server.
                </p>

                <button className="btn-primary" onClick={() => navigate("/")}>
                    Send files
                </button>
            </div>

            {/* FILE MANAGEMENT */}
            <div className="dashboard-card">
                <h3>File Management</h3>

                <p>
                    Upload, download and manage your secure files.
                </p>

                <button className="btn-primary" onClick={() => navigate("/files")}>
                    Open File Manager
                </button>
            </div>

            {/* ADMIN SECURITY DASHBOARD */}
            {user?.role === "admin" && (
                <div className="dashboard-card">
                    <h3>Security Monitoring</h3>

                    <p>
                        Monitor audit logs, login attempts,
                        file activities and security alerts.
                    </p>

                    <button className="btn-primary" onClick={() => navigate("/security")}>
                        Security Dashboard
                    </button>
                </div>
            )}
        </div>
    );
};

export default Dashboard;
