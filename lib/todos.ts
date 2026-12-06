/**
 * A possible improvement to an app. Each app lists its own in `lib/<slug>/todos.ts`
 * and passes them to its entry in `lib/apps.ts`. The /docs/todos page reads them from
 * there. App pages don't show them, so they don't get in the way of using the app.
 */
export interface TodoCard {
  title: string;
  summary: string;
  /** Rough effort: S is an evening, M is a weekend, L needs a backend or a login. */
  size: "S" | "M" | "L";
}
