import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Workspace } from "@/components/Workspace";
import { getProposal } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function generateMetadata(props: PageProps<"/p/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const proposal = getProposal(id);
  if (!proposal) return { title: "Proposal not found" };
  return {
    title: proposal.title,
    description: `A proposal for ${proposal.intake.companyName || proposal.intake.clientName}, made with Maddux.`,
    robots: { index: false, follow: false },
  };
}

export default async function ProposalPage(props: PageProps<"/p/[id]">) {
  const { id } = await props.params;
  const proposal = getProposal(id);
  if (!proposal) notFound();
  return <Workspace proposal={proposal} />;
}
