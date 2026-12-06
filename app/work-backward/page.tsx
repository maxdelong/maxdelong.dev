import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { WorkBackward } from "@/components/work-backward/WorkBackward";

export const metadata: Metadata = {
  title: "Work Backward",
  description: "Enter when you need to be somewhere and find out when to start each step.",
};

export default function WorkBackwardPage() {
  return (
    <div>
      <PageHeader title="Work Backward" description="Enter when you need to be there and find out when to start." />
      <WorkBackward />
    </div>
  );
}
