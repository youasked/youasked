// An inbox with nothing in it. Whether the widget is in the app already decides what there is to do.
import { appApi, type Setup, type WorkspaceApp } from "../api";
import { Link } from "../router";
import { appUrl } from "../session";
import { Empty, useLoad } from "../ui";

export function NoneYet({ app, icon, title, children }: { app: WorkspaceApp; icon: string; title: string; children: string }) {
  const setup = useLoad(() => appApi<Setup>(app.id, "/setup"), [app.id]);
  if (setup.loading && !setup.data) return null;
  const working = setup.data?.seen;
  return (
    <Empty icon={icon} title={title} action={working ? undefined : <Link to={appUrl(app.id, "/install")} className="btn btn-primary">Open the install guide</Link>}>
      {working ? `YouAsked is working in ${app.name}. ${children}` : setup.data ? `${children} It isn't in ${app.name} yet. The guide takes about a minute.` : children}
    </Empty>
  );
}
