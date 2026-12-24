// The next step on pages people read while choosing: the command, a way in without a terminal, and the real thing
// to try on the spot. The site runs YouAsked on itself, so the bar opens our own board.
import type { ReactNode } from "react";
import { AskBar } from "@youasked/react";
import { INSTALL_CMD } from "./content";
import { CopyButton } from "./ui";

export function TryIt({ title = "Try it in your app", live, children }: { title?: string; live?: boolean; children?: ReactNode }) {
  return (
    <aside className="try-it">
      <div className="try-it-top">
        <div>
          <b>{title}</b>
          <span>Free for one live app. No card.</span>
        </div>
        <div className="try-it-do">
          <span className="try-it-cmd">
            <code>{INSTALL_CMD}</code>
            <CopyButton text={INSTALL_CMD} />
          </span>
          <a className="btn btn-ink" href="https://app.youasked.dev">
            Start free
          </a>
        </div>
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
