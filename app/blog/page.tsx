import type { Metadata } from "next";
import Link from "next/link";
import Sheet from "../components/Sheet";
import { getBlogPosts } from "../../lib/content";

export const metadata: Metadata = { title: "Blog | Jun Shen", description: "What I'm building, learning and thinking about." };

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" });
}

export default function BlogPage() {
  return (
    <Sheet>
      <div className="col">
        <h1>Blog</h1>
        <p>What I&apos;m building, what I&apos;m learning, and things I can&apos;t stop thinking about.</p>
        <ul className="entries">
          {getBlogPosts().map((post) => (
            <li key={post.slug}>
              <h2><Link href={`/blog/${post.slug}`}>{post.title}</Link><span>{fmtDate(post.date)}</span></h2>
              <p>{post.description}</p>
              <p className="dim">{post.category}, {post.readTime} min read</p>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
