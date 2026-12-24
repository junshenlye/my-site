"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { label: "Projects", href: "/projects" },
  { label: "Experience", href: "/experience" },
  { label: "Blog", href: "/blog" },
];

export default function Nav() {
  const pathname = usePathname();

  return (
    <header className="wide-col site-nav">
        <Link href="/">Jun Shen</Link>
        <nav className="links" aria-label="Main">
          {links.map(({ label, href }) => (
            <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
    </header>
  );
}
