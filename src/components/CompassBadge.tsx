interface CompassBadgeProps {
  degrees: number;
  cardinal: string;
  suspended?: boolean;
  ariaLabel?: string;
}

export function CompassBadge({ degrees, cardinal, suspended = false, ariaLabel }: CompassBadgeProps) {
  return (
    <div
      className="flex flex-col items-center justify-center shrink-0"
      aria-label={ariaLabel ?? `Compass bearing ${cardinal} ${degrees} degrees`}
    >
      <svg
        width="76"
        height="76"
        viewBox="0 0 80 80"
        className="block"
        role="img"
        aria-hidden="true"
      >
        <circle
          cx="40"
          cy="40"
          r="35"
          fill="#FFFFFF"
          stroke={suspended ? '#991B1B' : '#0F172A'}
          strokeWidth="2.5"
        />
        <text x="40" y="15" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F172A">
          N
        </text>
        <text x="67" y="43.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
          E
        </text>
        <text x="40" y="72" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
          S
        </text>
        <text x="13" y="43.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
          W
        </text>

        <g transform={`rotate(${degrees} 40 40)`}>
          <polygon
            points="40,18 46,42 40,38 34,42"
            fill={suspended ? '#991B1B' : '#0B3B66'}
          />
          <polygon
            points="40,62 45,42 40,46 35,42"
            fill="#CBD5E1"
          />
          <circle cx="40" cy="40" r="3.5" fill="#0F172A" />
        </g>
      </svg>
      <span className="mt-1 text-sm font-bold text-slate-900 tabular-nums">
        {cardinal} · {degrees}°
      </span>
    </div>
  );
}
