import Link from "next/link";
import type { Result } from "../../lib/content";

export default function ResultRows({ results }: { results: Result[] }) {
  return (
    <ul className="results">
      {results.map((r) => (
        <li key={r.event}>
          <b>{r.place}</b>
          <div>
            <h3>{r.href ? <Link href={r.href}>{r.event}</Link> : r.event}</h3>
            <p className="dim">{r.note}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
