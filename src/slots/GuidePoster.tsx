import { GUIDE_META, type GuideSlotId } from './index';
import { LANTERN_PLAIN, MASTER_DEFS } from './duskwind-lanterns/art';
import { KIT_POSTERS } from './posterArt';

/** Lobby tile art, in the same 360x220 frame as the other posters */
export default function GuidePoster({ slotId }: { slotId: GuideSlotId }) {
  const m = GUIDE_META[slotId];
  return (
    <svg viewBox="0 0 360 220" className="w-full h-full" aria-hidden="true">
      <rect width="360" height="220" fill={m.theme.bgSecondary} />
      <circle cx="180" cy="100" r="92" fill={m.accentSecondary} opacity="0.22" />
      {KIT_POSTERS[slotId] ? (
        <g>
          <defs dangerouslySetInnerHTML={{ __html: KIT_POSTERS[slotId].defs }} />
          <rect y="160" width="360" height="60" fill={m.theme.bgPrimary} opacity="0.85" />
          {[[34, 64, 92], [112, 20, 136], [234, 64, 92]].map(([x, y, size], i) => (
            <svg key={x} x={x} y={y} width={size} height={size} viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: KIT_POSTERS[slotId].picks[i] }} />
          ))}
          {[60, 170, 270].map((x) => <rect key={x} x={x} y={186 + (x % 3) * 6} width="34" height="3" rx="1.5" fill={m.accent} opacity="0.4" />)}
        </g>
      ) : slotId === 'duskwind-lanterns' ? (
        <g>
          <defs dangerouslySetInnerHTML={{ __html: MASTER_DEFS }} />
          <rect y="150" width="360" height="70" fill={m.theme.bgPrimary} opacity="0.85" />
          <path d="M0 152 L70 118 L130 140 L200 104 L270 136 L360 112 L360 156 L0 156 Z" fill="#1a1238" />
          {[[44, 40, 52], [250, 20, 60], [150, 6, 96], [300, 84, 40], [96, 96, 36]].map(([x, y, size]) => (
            <svg key={x} x={x} y={y} width={size} height={size} viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: LANTERN_PLAIN }} />
          ))}
          {[60, 170, 270].map((x) => <rect key={x} x={x} y={176 + (x % 3) * 8} width="34" height="3" rx="1.5" fill={m.accent} opacity="0.4" />)}
        </g>
      ) : slotId === 'spore-canopy' ? (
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
