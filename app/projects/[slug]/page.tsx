import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import MotorPanel from "../../components/MotorPanel";
import Sheet from "../../components/Sheet";
import { getProject, getProjects } from "../../../lib/content";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return getProjects().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const result = getProject(slug);
  if (!result) return {};
  return { title: `${result.meta.title} | Jun Shen`, description: result.meta.description };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const result = getProject(slug);
  if (!result) notFound();
  const { meta, html } = result;

  return (
    <Sheet>
      <article className="col">
        <ViewTransition name={`project-${slug}`} share="morph"><h1>{meta.title}</h1></ViewTransition>
        <p className="lead">{meta.description}</p>
        <dl className="facts">
          <dt>Status</dt><dd>{meta.status}</dd>
          <dt>Built with</dt><dd>{meta.builtWith}</dd>
          {meta.result && <><dt>Result</dt><dd>{meta.result}</dd></>}
          {meta.githubRepo && <><dt>Code</dt><dd><a href={`https://github.com/junshenlye/${meta.githubRepo}`}>See it on GitHub</a></dd></>}
        </dl>
        {slug === "flume" && <MotorPanel />}
        <div className="post-body" dangerouslySetInnerHTML={{ __html: html }} />
        <p className="more"><Link href="/projects">All projects</Link></p>
      </article>
    </Sheet>
  );
}
