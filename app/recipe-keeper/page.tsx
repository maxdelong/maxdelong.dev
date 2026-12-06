import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { LibraryLoader } from "@/components/recipe-keeper/Loaders";

export const metadata: Metadata = {
  title: "Recipe Keeper",
  description: "Import recipes from any site into one clean layout, then cook from them.",
};

export default function RecipeKeeperPage() {
  return (
    <div>
      <PageHeader
        title="Recipe Keeper"
        description="Import recipes from any site into one clean layout. Your recipes stay in this browser."
      />
      <LibraryLoader />
    </div>
  );
}
