import type { TodoCard } from "@/lib/todos";

export const todos: TodoCard[] = [
  {
    title: "Sync across devices",
    summary: "Save recipes to an account so they follow you from laptop to phone. Needs a database and a login. The backup file is already shaped for it: upload it once, then sync with deleted-recipe records.",
    size: "L",
  },
  {
    title: "AI on the live site",
    summary: "AI reading only runs where Anthropic credentials are set, which is a local sign-in for now. Before adding an API key to Vercel, put the site behind a family sign-in and keep the daily token count somewhere shared, since server memory resets.",
    size: "M",
  },
  {
    title: "Share from your phone",
    summary: "Make the site installable so it shows up in the phone's share sheet, like ReciMe. Android supports this; iPhone doesn't yet.",
    size: "M",
  },
  {
    title: "Grocery list",
    summary: "Add a recipe's ingredients to a shopping list, combined across recipes and grouped by aisle.",
    size: "M",
  },
  {
    title: "Unit conversion",
    summary: "Switch between cups and grams, and Fahrenheit and Celsius.",
    size: "S",
  },
  {
    title: "Older recipe formats",
    summary: "Also read the older microdata format that a few recipe sites still use instead of guessing from the page text.",
    size: "S",
  },
  {
    title: "Tighter import checks",
    summary: "Connect to the exact address that passed the safety check, so a site can't switch addresses between the check and the fetch.",
    size: "S",
  },
];
