"use client";

import dynamic from "next/dynamic";

function Loading() {
  return <p className="py-10 text-center text-sm text-muted">Opening your recipe box…</p>;
}

// Recipes are saved in the visitor's browser, so these only render there.
export const LibraryLoader = dynamic(() => import("./Library").then((module) => module.Library), {
  ssr: false,
  loading: Loading,
});

export const RecipeDetailLoader = dynamic(
  () => import("./RecipeDetail").then((module) => module.RecipeDetail),
  { ssr: false, loading: Loading }
);
