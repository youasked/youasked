// The next step on pages people read while choosing: a way in, the command with what it does to your project, and the
// real thing to try on the spot. The site runs YouAsked on itself, so the bar opens our own board.
import type { ReactNode } from "react";
import { AskBar } from "@youasked/react";
import { INSTALL_CMD, START_URL } from "./content";
import { CopyButton } from "./ui";

export function TryIt({ title = "Try it in your app", live, children }: { title?: string; live?: boolean; children?: ReactNode }) {
  return (
    <aside className="try-it">
      <div className="try-it-top">
        <div>
          <b>{title}</b>
          <span>Free for one live app. No card.</span>
        </div>
        <a className="btn btn-cobalt" href={START_URL}>
          Start free
        </a>
      </div>
      <div className="try-it-do">
        <p>
          Or run this in your project. It makes a free test app and adds the widget, in React, Next.js, Vue, Expo, SwiftUI, Django, Rails, Laravel, plain HTML and more. Android gets the steps to follow. No account needed, and <code>--dry-run</code> shows what it would change first.
        </p>
        <span className="try-it-cmd">
          <code>{INSTALL_CMD}</code>
          <CopyButton text={INSTALL_CMD} />
        </span>
      </div>
      {live && (
        <div className="try-it-live">
          <p>Or try it here. This is YouAsked, running on this page: ask us for something, or vote on what others asked for.</p>
          <AskBar />
        </div>
      )}
      {children && <p className="try-it-more">{children}</p>}
    </aside>
  );
}
