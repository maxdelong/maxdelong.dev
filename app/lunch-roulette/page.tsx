import type { Metadata } from "next";
import { LunchRouletteLoader } from "@/components/lunch-roulette/LunchRouletteLoader";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = {
  title: "Lunch Roulette",
  description: "Spin your own list of lunch places. Vetoes come with punishments.",
};

export default function LunchRoulettePage() {
  return (
    <div>
      <PageHeader
        title="Lunch Roulette"
        description="Let the wheel settle it. Your list stays in this browser."
      />
      <LunchRouletteLoader />
    </div>
  );
}
