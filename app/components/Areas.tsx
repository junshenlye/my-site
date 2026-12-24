import type { Area } from "../../lib/content";

/** One block for each job or project that involved this kind of work. */
export default function Areas({ areas }: { areas: Area[] }) {
  return (
    <dl className="areas">
      {areas.map(({ name, places }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>
            <span className="blocks" aria-hidden="true">{places.map((p) => <i key={p} />)}</span>
            <span className="dim">{places.join(", ")}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
