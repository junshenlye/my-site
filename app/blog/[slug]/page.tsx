import type { Metadata } from "next";
import Link from "next/link";
import Sheet from "../../components/Sheet";
import { getBlogPost, getBlogPosts } from "../../../lib/content";

export const dynamicParams = false;   // unknown addresses are a 404

export async function generateStaticParams() {
  return getBlogPosts().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const { meta } = getBlogPost(slug);
  const title = `${meta.title} | Jun Shen`;

  return {
    title,
    description: meta.description,
    openGraph: {
      title,
      description: meta.description,
      type: "article",
      publishedTime: meta.date,
    },
    twitter: {
      card: "summary",
      title,
      description: meta.description,
    },
  };
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-SG", { day: "numeric", month: "long", year: "numeric" });
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { meta, html } = getBlogPost(slug);

  return (
    <Sheet>
      <article className="col">
        <h1>{meta.title}</h1>
        <p className="lead">{meta.description}</p>
        <p className="dim">{fmtDate(meta.date)}<br />{meta.category}, {meta.readTime} min read</p>
        <div className="post-body" dangerouslySetInnerHTML={{ __html: html }} />
        <p className="more"><Link href="/blog">All posts</Link></p>
      </article>
    </Sheet>
  );
}
