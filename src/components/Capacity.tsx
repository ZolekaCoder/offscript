/** Time budget drawn to scale: bar length is exact minutes on a fixed weekly axis. */
export function Capacity({ filming, editing }: { filming: number; editing: number }) {
  const total = filming + editing;
  const axis = Math.max(240, Math.ceil(total / 60) * 60);
  const ticks = [0, axis / 4, axis / 2, (3 * axis) / 4, axis];
  return (
    <div className="capacity">
      <div className="track" role="img" aria-label={`${filming} minutes filming and ${editing} minutes editing per week, ${total} minutes in total`}>
        <span className="film" style={{ width: `${(filming / axis) * 100}%` }} />
        <span className="edit" style={{ width: `${(editing / axis) * 100}%` }} />
      </div>
      <div className="scale" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
      <p className="cap-note">
        <span className="swatch" style={{ background: "var(--rail)" }} /> Filming {filming} min · <span className="swatch" style={{ background: "#8e9ad6" }} /> Editing {editing} min · {total} min per week. Later phases must fit inside this.
      </p>
    </div>
  );
}
