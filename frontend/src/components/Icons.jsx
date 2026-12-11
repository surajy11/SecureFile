const base = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true
};

export const UploadIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M12 15V4" />
        <path d="m7 8 5-5 5 5" />
        <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
);

export const DownloadIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M12 3v12" />
        <path d="m7 11 5 5 5-5" />
        <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
    </svg>
);

export const CheckIcon = (props) => (
    <svg {...base} {...props}>
        <path d="m5 12 5 5L20 7" />
    </svg>
);

export const CloseIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M6 6l12 12M18 6 6 18" />
    </svg>
);

export const FileIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5" />
    </svg>
);

export const SunIcon = (props) => (
    <svg {...base} width={16} height={16} {...props}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
);

export const MoonIcon = (props) => (
    <svg {...base} width={16} height={16} {...props}>
        <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
    </svg>
);

export const LogoMark = (props) => (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" {...props}>
        <path
            d="M17 2.5 20.4 13.6 31.5 17 20.4 20.4 17 31.5 13.6 20.4 2.5 17 13.6 13.6Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
        />
        <circle cx="17" cy="17" r="2.6" fill="var(--accent)" />
    </svg>
);

export const LockIcon = (props) => (
    <svg {...base} {...props}>
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
);

export const ShieldIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />
        <path d="m9 12 2 2 4-4" />
    </svg>
);

export const UsersIcon = (props) => (
    <svg {...base} {...props}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20c0-3 3-5 6-5s6 2 6 5" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M16 14.5c3 0 5 1.8 5 4.5" />
    </svg>
);

export const LinkIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </svg>
);

export const ListIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />
    </svg>
);

export const BellIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8" />
        <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
);

export const ServerIcon = (props) => (
    <svg {...base} {...props}>
        <rect x="3" y="4" width="18" height="6" rx="2" />
        <rect x="3" y="14" width="18" height="6" rx="2" />
        <path d="M7 7h.01M7 17h.01" />
    </svg>
);

export const BoltIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
    </svg>
);

export const ArrowIcon = (props) => (
    <svg {...base} {...props}>
        <path d="M5 12h14" />
        <path d="m13 6 6 6-6 6" />
    </svg>
);
