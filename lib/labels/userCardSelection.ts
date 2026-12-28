/** Which users get a card, as chosen on the card page. */

export interface CardUser {
  id: number;
  firstName: string;
  lastName: string;
  schoolGrade: string;
  createdAt: number;
}

export type CardSelection =
  | { mode: "all" }
  | { mode: "class"; schoolGrade: string }
  | { mode: "newest"; count: number }
  | { mode: "single"; ids: number[] };

export function selectUsers(
  users: CardUser[],
  selection: CardSelection,
): CardUser[] {
  switch (selection.mode) {
    case "all":
      return users;
    case "class":
      return users.filter((u) => u.schoolGrade === selection.schoolGrade);
    case "newest":
      return [...users]
        .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id)
        .slice(0, Math.max(0, selection.count));
    case "single":
      return users.filter((u) => selection.ids.includes(u.id));
  }
}

/**
 * Query parameter for /api/report/userlabels. "All" needs none, which also
 * keeps the address short for large libraries.
 */
export function selectionQuery(
  users: CardUser[],
  selection: CardSelection,
): Record<string, string> {
  if (selection.mode === "all") return {};
  return {
    ids: selectUsers(users, selection)
      .map((u) => u.id)
      .join(","),
  };
}
