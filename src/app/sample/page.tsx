import type { Metadata } from "next";
import { Workspace } from "@/components/Workspace";
import { SAMPLE_PROPOSAL } from "@/lib/sample";

export const metadata: Metadata = {
  title: "Sample proposal",
  description: "A sample Maddux proposal for Orange Moon Spa, with its score and predicted objections.",
};

export default async function SamplePage(props: PageProps<"/sample">) {
  const sp = await props.searchParams;
  const notice = sp.fallback === "1" ? "fallback" : null;
  return <Workspace proposal={SAMPLE_PROPOSAL} mode="sample" notice={notice} />;
}
