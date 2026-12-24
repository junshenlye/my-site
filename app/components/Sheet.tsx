import { ViewTransition } from "react";
import Nav from "./Nav";

/** The shell every page sits in. */
export default function Sheet({ children, home = false }: { children: React.ReactNode; home?: boolean }) {
  return (
    <div className={home ? "sheet is-home" : "sheet"}>
      <Nav />
      <ViewTransition><main>{children}</main></ViewTransition>
      <footer className="wide-col site-footer">
        <p>Jun Shen, Singapore.</p>
        <p className="links">
          <a href="https://github.com/junshenlye">GitHub</a>
          <a href="https://www.linkedin.com/in/junshenlye/">LinkedIn</a>
        </p>
      </footer>
    </div>
  );
}
