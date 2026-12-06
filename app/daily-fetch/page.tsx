import type { Metadata } from "next";
import { DailyFetchLoader } from "@/components/daily-fetch/DailyFetchLoader";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = {
  title: "Daily Fetch",
  description: "One throw a day. Land the ball as close to the dog as you can.",
};

export default function DailyFetchPage() {
  return (
    <div>
      <PageHeader
        title="Daily Fetch"
        description="Everyone gets the same dog and wind each day. Land the ball as close as you can."
      />
      <DailyFetchLoader />
    </div>
  );
}
