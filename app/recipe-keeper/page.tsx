import type { Metadata } from "next";
import { PageHeader } from "@/components/PageHeader";
import { LibraryLoader } from "@/components/recipe-keeper/Loaders";
import { TodoCards } from "@/components/TodoCards";
import { todos } from "@/lib/recipe-keeper/todos";

export const metadata: Metadata = {
  title: "Recipe Keeper",
  description: "Import recipes from any site into one clean layout, then cook from them.",
};

export default function RecipeKeeperPage() {
  return (
    <div className="flex flex-col gap-8">
      <div>
        <PageHeader
          title="Recipe Keeper"
          description="Import recipes from any site into one clean layout. Your recipes stay in this browser."
        />
        <LibraryLoader />
      </div>
      <TodoCards cards={todos} />
    </div>
  );
}
