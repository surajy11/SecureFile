import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import SendPanel from "../components/SendPanel";
import ReceivePanel from "../components/ReceivePanel";
import {
    ArrowIcon,
    BellIcon,
    BoltIcon,
    CheckIcon,
    DownloadIcon,
    ListIcon,
    LinkIcon,
    LockIcon,
    ServerIcon,
    ShieldIcon,
    UploadIcon,
    UsersIcon
} from "../components/Icons";

const ticker = [
    "No size limit",
    "Encrypted in transit",
    "Nothing stored on the server",
    "AES-256-GCM vault",
    "Every action audit logged",
    "Peer to peer"
];

const highlights = [
    [BoltIcon, "No file size", "limit"],
    [ServerIcon, "Nothing stored", "on the server"],
    [LockIcon, "AES-256-GCM", "vault encryption"],
    [ListIcon, "Every action", "audit logged"]
];

const steps = [
    {
        title: "Pick your files",
        text: "Drop one file or many, of any size. Nothing is uploaded anywhere."
    },
    {
        title: "Share the code",
        text: "You get a 6-character code, a link and a QR code. Send it to the receiver in chat, or read it out loud."
    },
    {
        title: "Stream directly",
        text: "The receiver connects and chooses where to save. The file flows browser to browser, encrypted by WebRTC and checked with SHA-256."
    }
];

const security = [
    {
        icon: LockIcon,
        title: "AES-256-GCM encryption",
        text: "Vault files are encrypted before they are stored, using authenticated encryption that detects tampering."
    },
    {
        icon: UsersIcon,
        title: "Role-based access",
        text: "Separate user and admin roles. Security dashboards are only visible to admins."
    },
    {
        icon: LinkIcon,
        title: "Controlled sharing",
        text: "View-only or view and download, with optional expiry, download limit and password. Revoke any time."
    },
    {
        icon: ListIcon,
        title: "Complete audit trail",
        text: "Logins, uploads, downloads, shares, conversions, deletions and denied access attempts are all recorded."
    },
    {
        icon: BellIcon,
        title: "Anomaly alerts",
        text: "Rules flag repeated failed logins, repeated unauthorized access and unusually frequent downloads."
    },
    {
        icon: ServerIcon,
        title: "Hardened server",
        text: "HTTPS, security headers, bcrypt-hashed passwords, short-lived JWT sessions and login rate limiting."
    }
];

const tools = [
    ["Word to PDF", "Convert .docx, .doc, .odt and .rtf files on the server."],
    ["PDF to Word", "Beta. Works best on simple text PDFs."],
    ["Merge PDFs", "Combine several PDFs into one, privately in your browser."],
    ["Extract pages", "Keep only the pages you need, for example 1-3, 5."],
    ["Images to PDF", "Turn JPG and PNG images into a single PDF."]
];

const faqs = [
    [
        "Is my file stored anywhere during an instant transfer?",
        "No. The SecureFile server only relays tiny connection messages. The file itself streams from your browser to the receiver's browser and is never written to the server."
    ],
    [
        "Why do both tabs have to stay open?",
        "An instant transfer is a live stream, not a stored upload. If either tab is closed or the connection drops, the transfer stops and you start again."
    ],
    [
        "Is there a file size limit?",
        "No limit is enforced. On Chrome and Edge the receiver writes straight to disk, so even very large files work. Other browsers hold the file in memory first, so they suit smaller files."
    ],
    [
        "Do both devices need to be on the same network?",
        "Same Wi-Fi or LAN works best and needs no internet. Across different networks it can fail, because this project does not include a relay server."
    ],
    [
        "When should I use the vault instead?",
        "Use the vault when the receiver is offline or you want the file to stay available. Vault files are encrypted, shared per user, and every access is logged."
    ]
];

function Head({ eyebrow, title, text }) {
    return (
        <header className="section-head">
            <span className="eyebrow">{eyebrow}</span>
            <h2>{title}</h2>
            {text && <p className="muted">{text}</p>}
        </header>
    );
}

function Stamp() {
    return (
        <svg
            className="stamp"
            viewBox="0 0 200 200"
            role="img"
            aria-label="Secure, peer to peer, encrypted"
        >
            <defs>
                <path
                    id="stamp-circle"
                    d="M100,100 m-72,0 a72,72 0 1,1 144,0 a72,72 0 1,1 -144,0"
                />
            </defs>

            <circle cx="100" cy="100" r="97" className="stamp-line" />
            <circle cx="100" cy="100" r="50" className="stamp-line" />

            <g className="stamp-ring">
                <text className="stamp-text">
                    <textPath
                        href="#stamp-circle"
                        textLength="448"
                        lengthAdjust="spacing"
                    >
                        SECURE * PEER TO PEER * NO CLOUD * ENCRYPTED *
                    </textPath>
                </text>
            </g>

            <g
                transform="translate(86 86) scale(1.17)"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <rect x="5" y="11" width="14" height="10" rx="1" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </g>
        </svg>
    );
}

export default function Home() {
    const [params] = useSearchParams();
    const { user } = useAuth();

    const codeFromLink = params.get("code") || "";

    const [tab, setTab] = useState(codeFromLink ? "receive" : "send");

    return (
        <>
            {/* ---------------- HERO ---------------- */}
            <section className="band topo">
                <div className="home">
                    <div className="hero">
                        <span className="eyebrow">Peer-to-peer file transfer</span>

                        <h1>
                            Private. Direct. <br />
                            Unlimited<span className="accent">.</span>
                        </h1>

                        <p className="lead">
                            Send files of any size from your browser straight
                            to another device. No account, no cloud, and
                            nothing kept on the server.
                        </p>

                        <div className="hero-actions">
                            <a href="#transfer" className="btn-primary link-btn">
                                Send a file
                            </a>

                            <a href="#how" className="text-link">
                                See how it works <ArrowIcon width={18} height={18} />
                            </a>
                        </div>
                    </div>

                    <div className="card-wrap">
                        <Stamp />

                        <section
                            id="transfer"
                            className="transfer-card"
                            aria-label="File transfer"
                        >
                            <div className="tabs" role="tablist">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === "send"}
                                    className={tab === "send" ? "active" : ""}
                                    onClick={() => setTab("send")}
                                >
                                    <UploadIcon width={18} height={18} /> Send
                                </button>

                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={tab === "receive"}
                                    className={tab === "receive" ? "active" : ""}
                                    onClick={() => setTab("receive")}
                                >
                                    <DownloadIcon width={18} height={18} /> Receive
                                </button>
                            </div>

                            {/* Both stay mounted so switching tabs never cuts a transfer */}
                            <div hidden={tab !== "send"}>
                                <SendPanel />
                            </div>

                            <div hidden={tab !== "receive"}>
                                <ReceivePanel initialCode={codeFromLink} />
                            </div>
                        </section>
                    </div>
                </div>
            </section>

            {/* ---------------- TICKER ---------------- */}
            <div className="ticker" aria-hidden="true">
                <div className="ticker-track">
                    {[...ticker, ...ticker, ...ticker, ...ticker].map((text, i) => (
                        <span key={i}>
                            {text} <b>*</b>
                        </span>
                    ))}
                </div>
            </div>

            {/* ---------------- HIGHLIGHTS (light) ---------------- */}
            <section className="band band-light">
                <div className="section highlights-section">
                    <ul className="highlights">
                        {highlights.map(([Icon, line1, line2]) => (
                            <li key={line1}>
                                <Icon width={58} height={58} strokeWidth={1.4} />
                                <strong>
                                    {line1}
                                    <br />
                                    {line2}
                                </strong>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            {/* ---------------- HOW IT WORKS ---------------- */}
            <section className="band" id="how">
                <div className="section">
                    <Head
                        eyebrow="How it works"
                        title="Three steps, no sign-up"
                        text="Your files never leave the two browsers involved."
                    />

                    <ol className="steps">
                        {steps.map((step, i) => (
                            <li key={step.title}>
                                <span className="step-num">
                                    {String(i + 1).padStart(2, "0")}
                                </span>
                                <h3>{step.title}</h3>
                                <p>{step.text}</p>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            {/* ---------------- TWO MODES (light) ---------------- */}
            <section className="band band-light">
                <div className="section">
                    <Head
                        eyebrow="Two ways to share"
                        title="Pick the one that fits"
                        text="Send something right now, or keep it safe for later."
                    />

                    <div className="modes">
                        <article className="mode">
                            <span className="mode-icon"><BoltIcon /></span>
                            <span className="tag">No login needed</span>
                            <h3>Instant transfer</h3>

                            <ul className="checks">
                                <li><CheckIcon /> Live browser-to-browser stream</li>
                                <li><CheckIcon /> No file size cap</li>
                                <li><CheckIcon /> Nothing stored on any server</li>
                                <li><CheckIcon /> Both tabs stay open until done</li>
                            </ul>

                            <a href="#transfer" className="btn-primary link-btn">
                                Start sending
                            </a>
                        </article>

                        <article className="mode featured">
                            <span className="mode-icon"><ShieldIcon /></span>
                            <span className="tag">Account required</span>
                            <h3>Secure vault</h3>

                            <ul className="checks">
                                <li><CheckIcon /> Encrypted with AES-256-GCM</li>
                                <li><CheckIcon /> Expiry, download limit and password</li>
                                <li><CheckIcon /> Revoke access at any time</li>
                                <li><CheckIcon /> Every action written to the audit log</li>
                            </ul>

                            {user ? (
                                <Link to="/files" className="btn-primary link-btn">
                                    Open My files
                                </Link>
                            ) : (
                                <Link to="/register" className="btn-primary link-btn">
                                    Create free account
                                </Link>
                            )}
                        </article>
                    </div>
                </div>
            </section>

            {/* ---------------- SECURITY TILES ---------------- */}
            <section className="band">
                <div className="section">
                    <Head
                        eyebrow="Built for security"
                        title="Protection at every layer"
                        text="Beyond fast transfers, SecureFile is a full access management platform."
                    />

                    <div className="tiles">
                        {security.map(({ icon: Icon, title, text }) => (
                            <article key={title} className="tile">
                                <Icon width={52} height={52} strokeWidth={1.5} />
                                <h3>{title}</h3>
                                <p>{text}</p>
                            </article>
                        ))}
                    </div>
                </div>
            </section>

            {/* ---------------- DOCUMENT TOOLS (light) ---------------- */}
            <section className="band band-light">
                <div className="section">
                    <Head
                        eyebrow="Document tools"
                        title="Convert and edit documents"
                        text="Handy utilities built into the same platform. PDF tools run in your browser, converters need a login."
                    />

                    <div className="rows">
                        {tools.map(([title, text], i) => (
                            <Link to="/tools" className="row" key={title}>
                                <span className="row-num">
                                    {String(i + 1).padStart(2, "0")}
                                </span>
                                <span className="row-title">{title}</span>
                                <span className="row-text">{text}</span>
                                <ArrowIcon className="row-arrow" />
                            </Link>
                        ))}
                    </div>
                </div>
            </section>

            {/* ---------------- FAQ ---------------- */}
            <section className="band">
                <div className="section narrow">
                    <Head eyebrow="FAQ" title="Good to know" />

                    <div className="faq">
                        {faqs.map(([question, answer]) => (
                            <details key={question}>
                                <summary>{question}</summary>
                                <p>{answer}</p>
                            </details>
                        ))}
                    </div>
                </div>
            </section>

            {/* ---------------- CTA (orange) ---------------- */}
            <section className="band band-orange">
                <div className="section cta">
                    <h2>Ready to share securely?</h2>

                    <p>
                        Send a file in seconds, or sign in to manage encrypted
                        files with full access control.
                    </p>

                    <div className="cta-actions">
                        <a href="#transfer" className="btn-primary link-btn">
                            Send files now
                        </a>

                        <Link to={user ? "/dashboard" : "/login"} className="btn-ghost">
                            {user ? "Go to dashboard" : "Login"}
                        </Link>
                    </div>
                </div>
            </section>
        </>
    );
}
