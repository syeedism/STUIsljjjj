import { SlotPosterArt } from './components/SlotPosterArt';
import type { GameId } from './games/types';

/** Square game tile, three to a row on every screen size */
export default function GameTile({ id, title, onClick }: { id: GameId; title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={`slot-card-${id}`}
      aria-label={`Open ${title}`}
      className="holo-tile relative aspect-square w-full overflow-hidden rounded-xl sm:rounded-2xl border border-white/15 bg-[#13151b] cursor-pointer"
    >
      {id === 'poker-arena' ? (
        <span className="absolute inset-0 flex items-center justify-center gap-1 bg-[radial-gradient(circle,#0f5c43,#070b0f)] text-2xl sm:text-5xl font-extrabold">
          <span className="rounded bg-white px-1 text-slate-900 -rotate-12">A♠</span>
          <span className="rounded bg-white px-1 text-red-600 rotate-6">A♥</span>
        </span>
      ) : (
        // The posters are wide, so the sides are cropped to fill a square
        <span className="absolute inset-0 flex justify-center [&>svg]:h-full [&>svg]:w-[164%] [&>svg]:flex-none">
          <SlotPosterArt slotId={id} />
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent px-1 pt-4 pb-1.5 text-center text-[11px] sm:text-base font-extrabold leading-tight text-white">
        {title}
      </span>
    </button>
  );
}
