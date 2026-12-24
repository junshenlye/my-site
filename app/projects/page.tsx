import type { Metadata } from "next";
import Link from "next/link";
import { ViewTransition } from "react";
import Sheet from "../components/Sheet";
import { getProjects } from "../../lib/content";

export const metadata: Metadata = { title: "Projects | Jun Shen", description: "Things I've built, and what came of them." };

export default function ProjectsPage() {
  return (
    <Sheet>
      <div className="col">
        <h1>Projects</h1>
        <ul className="entries">
          {getProjects().map((p) => (
            <li key={p.slug}>
              <ViewTransition name={`project-${p.slug}`} share="morph"><h2><Link href={`/projects/${p.slug}`}>{p.title}</Link></h2></ViewTransition>
              <p>{p.description}</p>
              <p className="dim">{p.result ?? p.status}</p>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
