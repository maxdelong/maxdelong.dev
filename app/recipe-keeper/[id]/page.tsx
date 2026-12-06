import type { Metadata } from "next";
import { RecipeDetailLoader } from "@/components/recipe-keeper/Loaders";

export const metadata: Metadata = {
  title: "Recipe",
};

export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RecipeDetailLoader id={id} />;
}
