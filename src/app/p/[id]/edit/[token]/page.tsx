import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Workspace } from "@/components/Workspace";
import { canEdit, getProposal } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/p/[id]/edit/[token]">): Promise<Metadata> {
  const { id, token } = await props.params;
  const proposal = canEdit(id, token) ? getProposal(id) : null;
  return {
    title: proposal ? `Editing: ${proposal.title}` : "Proposal not found",
    robots: { index: false, follow: false },
    // Keep the secret edit link out of Referer headers.
    referrer: "no-referrer",
  };
}

/** The owner's private editor. A wrong token looks the same as a missing proposal. */
export default async function EditProposalPage(props: PageProps<"/p/[id]/edit/[token]">) {
  const { id, token } = await props.params;
  if (!canEdit(id, token)) notFound();
  const proposal = getProposal(id);
  if (!proposal) notFound();
  return <Workspace proposal={proposal} mode="edit" editToken={token} />;
}
