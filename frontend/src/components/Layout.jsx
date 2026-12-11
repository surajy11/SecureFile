import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LogoMark, MoonIcon, SunIcon } from "./Icons";

export default function Layout() {
    const { user, logout } = useAuth();
    const navigate = useNavigate();

    const [theme, setTheme] = useState(
        () => localStorage.getItem("theme") || "dark"
    );

    useEffect(() => {
        document.documentElement.dataset.theme = theme;
        localStorage.setItem("theme", theme);
    }, [theme]);

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    return (
        <>
            <header className="navbar">
                <div className="navbar-inner">
                    <Link to="/" className="brand">
                        <LogoMark />
                        <span>
                            Secure<span className="brand-accent">File</span>
                        </span>
                    </Link>

                    <nav className="nav-links" aria-label="Main">
                        <NavLink to="/" end>Send files</NavLink>
                        <NavLink to="/tools">Tools</NavLink>
                        {user && <NavLink to="/files">My files</NavLink>}
                        {user && <NavLink to="/dashboard">Dashboard</NavLink>}
                        {user?.role === "admin" && (
                            <NavLink to="/security">Security</NavLink>
                        )}
                    </nav>

                    <div className="nav-actions">
                        <button
                            type="button"
                            className="theme-toggle"
                            onClick={() =>
                                setTheme(theme === "dark" ? "light" : "dark")
                            }
                            aria-label={`Switch to ${
                                theme === "dark" ? "light" : "dark"
                            } theme`}
                        >
                            <span className={theme === "light" ? "on" : ""}>
                                <SunIcon />
                            </span>
                            <span className={theme === "dark" ? "on" : ""}>
                                <MoonIcon />
                            </span>
                        </button>

                        {user ? (
                            <button
                                type="button"
                                className="btn-ghost"
                                onClick={handleLogout}
                            >
                                Logout
                            </button>
                        ) : (
                            <Link to="/login" className="btn-ghost">
                                Login
                            </Link>
                        )}
                    </div>
                </div>
            </header>

            <main className="page">
                <Outlet />
            </main>

            <footer className="footer">
                <div className="footer-inner">
                    <div className="footer-brand">
                        <Link to="/" className="brand">
                            <LogoMark />
                            <span>
                                Secure<span className="brand-accent">File</span>
                            </span>
                        </Link>

                        <p>
                            Secure file sharing and access management for your
                            local network.
                        </p>
                    </div>

                    <nav className="footer-links" aria-label="Footer">
                        <Link to="/">Send files</Link>
                        <Link to="/tools">Tools</Link>
                        <Link to="/files">My files</Link>
                        <Link to={user ? "/dashboard" : "/login"}>
                            {user ? "Dashboard" : "Login"}
                        </Link>
                    </nav>
                </div>

                <p className="footer-note">
                    Files sent with Send files go directly between devices and
                    are never stored by the SecureFile server.
                </p>
            </footer>
        </>
    );
}
