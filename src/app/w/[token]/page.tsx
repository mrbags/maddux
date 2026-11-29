import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Dashboard } from "@/components/Dashboard";
import { listProposals, workspaceByToken } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your proposals",
  robots: { index: false, follow: false },
  // Keep the secret workspace link out of Referer headers.
  referrer: "no-referrer",
};

/** The private workspace: the link is the login. A wrong token looks like a missing page. */
export default async function WorkspacePage(props: PageProps<"/w/[token]">) {
  const { token } = await props.params;
  const sp = await props.searchParams;
  const ws = workspaceByToken(token);
  if (!ws) notFound();
  return <Dashboard token={token} initialProfile={ws.profile} initialProposals={listProposals(ws.id)} welcome={sp.welcome === "1"} />;
}
