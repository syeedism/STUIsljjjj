/** Moving holographic sheen over the whole site. It never catches taps. */
export default function HoloBackground() {
  return (
    <div className="holo" aria-hidden="true">
      <div className="holo-colors" />
      <div className="holo-lines" />
    </div>
  );
}
