import Link from "next/link";
import Ask from "./components/Ask";
import Sheet from "./components/Sheet";
import { getBlogPosts, getQuestions } from "../lib/content";

export default function Home() {
  return (
    <Sheet home>
      <section className="hero">
        <div className="wide-col hero-inner">
          <Ask questions={getQuestions()}>
            <h1>Hi, I&apos;m Jun Shen.</h1>
            <p>I&apos;m a student in Singapore. I like computers, engineering and building stuff.</p>
          </Ask>
        </div>
      </section>

      <section className="wide-col part">
        <header>
          <h2>I write sometimes</h2>
        </header>
        <ul className="picks">
          {getBlogPosts().slice(0, 3).map((p) => (
            <li key={p.slug}>
              <h3><Link href={`/blog/${p.slug}`}>{p.title}</Link></h3>
              <p>{p.description}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="wide-col closing">
        <h2>Building something? I&apos;d like to hear about it.</h2>
        <p><a className="button" href="https://www.linkedin.com/in/junshenlye/">Say hi on LinkedIn</a></p>
      </section>
    </Sheet>
  );
}
