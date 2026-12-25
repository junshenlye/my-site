import type { Metadata } from "next";
import Link from "next/link";
import Sheet from "./components/Sheet";

export const metadata: Metadata = { title: "Not found | Jun Shen" };

export default function NotFound() {
  return (
    <Sheet>
      <div className="col">
        <h1>There&apos;s nothing here</h1>
        <p>This page has moved, or never existed.</p>
        <p className="more"><Link href="/">Back to the start</Link></p>
      </div>
    </Sheet>
  );
}
