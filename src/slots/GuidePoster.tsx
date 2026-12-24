import { GUIDE_META, type GuideSlotId } from './index';

/** Lobby tile art, in the same 360x220 frame as the other posters */
export default function GuidePoster({ slotId }: { slotId: GuideSlotId }) {
  const m = GUIDE_META[slotId];
  return (
    <svg viewBox="0 0 360 220" className="w-full h-full" aria-hidden="true">
      <rect width="360" height="220" fill={m.theme.bgSecondary} />
      <circle cx="180" cy="100" r="92" fill={m.accentSecondary} opacity="0.22" />
      {slotId === 'spore-canopy' ? (
        <g>
          <path d="M112 104c4-70 132-70 136 0z" fill={m.accentSecondary} />
          <path d="M158 104h44l10 66h-64z" fill={m.accent} />
          {[[140, 82], [180, 68], [220, 84]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="9" fill="#fff" opacity=".85" />)}
        </g>
      ) : (
        <g fill="none" stroke={m.accent} strokeWidth="9">
          <circle cx="180" cy="106" r="66" />
          <circle cx="180" cy="106" r="24" fill={m.accentSecondary} />
          {[0, 45, 90, 135].map((a) => <path key={a} d="M180 40v132" transform={`rotate(${a} 180 106)`} strokeWidth="5" />)}
        </g>
      )}
    </svg>
  );
}
