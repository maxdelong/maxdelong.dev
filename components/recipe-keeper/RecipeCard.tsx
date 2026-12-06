import Link from "next/link";
import { formatMinutes } from "@/lib/recipe-keeper/duration";
import type { Recipe } from "@/lib/recipe-keeper/types";
import { RecipePhoto } from "./RecipePhoto";

export function RecipeCard({ recipe, tags = [] }: Readonly<{ recipe: Recipe; tags?: string[] }>) {
  const details = [
    recipe.totalMinutes ? formatMinutes(recipe.totalMinutes) : null,
    recipe.sourceName,
  ].filter(Boolean);

  return (
    <Link href={`/recipe-keeper/${recipe.id}`} className="group flex flex-col gap-2 rounded-2xl">
      <div className="overflow-hidden rounded-2xl">
        <RecipePhoto
          src={recipe.imageUrl}
          alt=""
          className="aspect-square w-full transition-transform duration-300 group-hover:scale-105"
        />
      </div>
      <div className="px-0.5">
        <h3 className="line-clamp-2 text-sm leading-snug font-semibold text-ink group-hover:text-accent">
          {recipe.title}
        </h3>
        {details.length > 0 && <p className="mt-0.5 truncate text-xs text-muted">{details.join(" · ")}</p>}
        {tags.length > 0 && <p className="mt-0.5 truncate text-xs font-medium text-accent">{tags.join(" · ")}</p>}
      </div>
    </Link>
  );
}
