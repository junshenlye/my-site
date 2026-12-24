import type { Metadata } from "next";
import Areas from "../components/Areas";
import ResultRows from "../components/ResultRows";
import Sheet from "../components/Sheet";
import { getAreas, getExperience, getResults, getSkills, type ExperienceEntry } from "../../lib/content";

export const metadata: Metadata = { title: "Experience | Jun Shen", description: "Roles, education and competition results." };

function Entries({ entries }: { entries: ExperienceEntry[] }) {
  return (
    <ul className="entries">
      {entries.map((e) => (
        <li key={`${e.org}-${e.period}`}>
          <h3><span>{e.role}</span><span>{e.period}</span></h3>
          <p className="dim">{e.org}</p>
          {e.description && <p>{e.description}</p>}
          {e.tags.length > 0 && <p className="dim">{e.tags.join(", ")}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function ExperiencePage() {
  const entries = getExperience();

  return (
    <Sheet>
      <div className="col">
        <h1>Experience</h1>
        <p>Where I&apos;ve worked, what I did there, and what I&apos;ve won along the way.</p>

        <section id="work">
          <h2>Work</h2>
          <Entries entries={entries.filter((e) => e.type === "work")} />
        </section>

        <section id="results">
          <h2>Results</h2>
          <ResultRows results={getResults()} />
        </section>

        <section id="education">
          <h2>Education and certificates</h2>
          <Entries entries={entries.filter((e) => e.type === "education")} />
        </section>

        <section id="skills">
          <h2>Skills</h2>
          <p>One block is one job or project. Most of them needed more than one kind of work.</p>
          <Areas areas={getAreas()} />
          <dl className="skills">
            {getSkills().map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.items.split(" · ").join(", ")}</dd></div>)}
          </dl>
        </section>
      </div>
    </Sheet>
  );
}
