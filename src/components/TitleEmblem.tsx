export function TitleEmblem() {
  return (
    <div className="flex flex-col items-center gap-2">
      <svg
        width="108"
        height="88"
        viewBox="0 0 108 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="drop-shadow-[0_10px_24px_rgba(14,165,233,0.4)]"
      >
        {/* Crossed wooden Chogan polo mallets */}
        <g strokeLinecap="round" strokeLinejoin="round">
          {/* Mallet 1 */}
          <rect
            x="24"
            y="14"
            width="7"
            height="62"
            rx="3"
            transform="rotate(-38 24 14)"
            fill="#B45309"
            stroke="#451A03"
            strokeWidth="2.5"
          />
          <rect
            x="64"
            y="54"
            width="24"
            height="10"
            rx="3"
            transform="rotate(-38 64 54)"
            fill="#D97706"
            stroke="#451A03"
            strokeWidth="2.5"
          />
          {/* Mallet 2 */}
          <rect
            x="77"
            y="10"
            width="7"
            height="62"
            rx="3"
            transform="rotate(38 77 10)"
            fill="#B45309"
            stroke="#451A03"
            strokeWidth="2.5"
          />
          <rect
            x="22"
            y="62"
            width="24"
            height="10"
            rx="3"
            transform="rotate(38 22 62)"
            fill="#D97706"
            stroke="#451A03"
            strokeWidth="2.5"
          />
        </g>

        {/* Faceted Voxel Ice Shield */}
        <path
          d="M54 10L82 22V48C82 64 68 75 54 81C40 75 26 64 26 48V22L54 10Z"
          fill="url(#iceShieldGrad)"
          stroke="#BAE6FD"
          strokeWidth="3"
        />
        <path
          d="M54 16L76 26V47C76 60 65 69 54 74V16Z"
          fill="rgba(255,255,255,0.16)"
        />

        {/* Golden Sudo Coin Emblem Center */}
        <circle cx="54" cy="45" r="15" fill="url(#sudoGold)" stroke="#FEF08A" strokeWidth="2.5" />
        <polygon points="54,34 61,45 54,56 47,45" fill="#FFFBEB" />

        <defs>
          <linearGradient id="iceShieldGrad" x1="26" y1="10" x2="82" y2="81" gradientUnits="userSpaceOnUse">
            <stop stopColor="#38BDF8" />
            <stop offset="0.55" stopColor="#0284C7" />
            <stop offset="1" stopColor="#0C4A6E" />
          </linearGradient>
          <linearGradient id="sudoGold" x1="39" y1="30" x2="69" y2="60" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FDE047" />
            <stop offset="1" stopColor="#D97706" />
          </linearGradient>
        </defs>
      </svg>

      <div className="text-center">
        <h1
          className="text-4xl sm:text-5xl font-black tracking-tight text-white drop-shadow-[0_4px_16px_rgba(2,132,199,0.55)]"
          style={{ textWrap: 'balance' }}
        >
          چوگان یخی
        </h1>
        <p className="mt-1 text-sm text-sky-100/85">
          نبرد استراتژیک و طنز ۲ به ۲ روی یخ برای تصاحب سودو
        </p>
      </div>
    </div>
  );
}
