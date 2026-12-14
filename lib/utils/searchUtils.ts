import type { BookType } from "@/entities/BookType";
import type { RentalsUserType } from "@/entities/RentalsUserType";
import type { UserType } from "@/entities/UserType";

function hasOverdueBooks(rentals: Array<RentalsUserType>): boolean {
  return rentals.some((b) => b.remainingDays > 0);
}

export function searchAndRemoveKlasse(inputString: string) {
  // Find "klasse?" followed by the grade, up to the next whitespace. Grades are
  // free text ("1.1", "5-a", "1/2"), so don't whitelist characters here: any
  // character left out would remain in the string and be searched as a name.
  const regex = /klasse\?\s?(\S+)/gi;

  const match = regex.exec(inputString);
  //console.log("Klassenmatch", inputString, match);
  const foundKlasse = !!match;
  const klasse = match ? match[1] : "";
  const updatedString = inputString.replace(regex, "").trim();

  return {
    foundKlasse,
    klasse,
    updatedString,
  };
}

export function filterUsers(
  users: Array<UserType>,
  searchString: string,
  rentals: Array<RentalsUserType>,
  exactMatch: boolean = false,
): [Array<UserType>, number] {
  const exactMatchUserIdDefault = -1;
  if (searchString.length === 0) return [users, exactMatchUserIdDefault]; // nothing to do

  // If the search string is purely numeric, strip leading zeros
  // (barcodes may have leading zeros, but user IDs are stored without them)
  const strippedSearch = /^\d+$/.test(searchString)
    ? String(parseInt(searchString, 10))
    : searchString;

  const lowerCaseSearch = strippedSearch.toLowerCase();

  // Extract search modifiers (klasse, overdue)
  const { foundKlasse, klasse, updatedString } =
    searchAndRemoveKlasse(lowerCaseSearch);

  const searchPattern = {
    klasse: foundKlasse ? klasse.toLowerCase() : "",
    overdue: updatedString.indexOf("fällig?") > -1,
  };

  const finalString = searchPattern.overdue
    ? updatedString.replace("fällig?", "").trim()
    : updatedString;

  const searchWords = finalString.split(/\s+/).filter(Boolean);
  const isMultiWord = searchWords.length > 1;

  // Precompute which users have overdue books in a single pass over rentals,
  // instead of re-filtering the whole rentals array for every user
  // (was O(users * rentals), now O(users + rentals)).
  let overdueUserIds: Set<number> | null = null;
  if (searchPattern.overdue) {
    overdueUserIds = new Set();
    for (const r of rentals) {
      if (r.remainingDays > 0) overdueUserIds.add(r.userid);
    }
  }

  // Single pass over users: builds filteredUsers and finds the id-matched
  // user at the same time, instead of two separate .filter() passes.
  const filteredUsers: Array<UserType> = [];
  let idMatchedUser: UserType | null = null;

  for (const u of users) {
    const idStr = u.id!.toString();
    if (idStr === finalString) idMatchedUser = u;

    const lastName = u.lastName.toLowerCase();
    const firstName = u.firstName.toLowerCase();

    let foundString: boolean;
    if (isMultiWord) {
      // Only build the combined name strings when we actually need
      // multi-word matching (e.g. "donald duck").
      const comboA = `${firstName} ${lastName}`;
      const comboB = `${lastName} ${firstName}`;
      foundString = searchWords.every(
        (word) => comboA.includes(word) || comboB.includes(word),
      );
    } else {
      foundString =
        lastName.includes(finalString) ||
        firstName.includes(finalString) ||
        idStr.includes(finalString);
    }

    if (!foundString) continue;

    const foundClass =
      !foundKlasse ||
      (u.schoolGrade ?? "").toLowerCase().startsWith(searchPattern.klasse);

    if (!foundClass) continue;

    const foundOverdue =
      !searchPattern.overdue ||
      searchPattern.overdue === overdueUserIds!.has(u.id!);

    if (!foundOverdue) continue;

    filteredUsers.push(u);
  }

  const exactMatchUserIdRes =
    filteredUsers.length === 1
      ? filteredUsers[0].id!
      : idMatchedUser
        ? idMatchedUser.id!
        : exactMatchUserIdDefault;

  return [filteredUsers, exactMatchUserIdRes];
}

export function booksForUser(
  id: number,
  rentals: Array<RentalsUserType>,
): Array<RentalsUserType> {
  const userRentals = rentals.filter((r: RentalsUserType) => r.userid == id);
  //console.log("Filtered rentals", userRentals);
  return userRentals;
}

/**
 * If the query is a pure integer that exactly matches a book's numeric id,
 * move that book to the front of the result list.
 * All other books keep their original itemsjs relevance order.
 */
/**
 * If the query is a bare integer (leading zeros allowed) and a book with that
 * ID exists in `books` but is missing from `items`, put it first. Returns the
 * items and whether a book was added.
 */
export function ensureExactIdMatch(
  items: BookType[],
  books: BookType[],
  query: string,
): { items: BookType[]; added: boolean } {
  const trimmed = query.trim();
  if (!/^\d+$/.test(trimmed)) return { items, added: false };

  const targetId = parseInt(trimmed, 10);
  if (items.some((b) => b.id === targetId)) return { items, added: false };

  const book = books.find((b) => b.id === targetId);
  return book ? { items: [book, ...items], added: true } : { items, added: false };
}

export function promoteExactIdMatch(
  books: BookType[],
  query: string,
): BookType[] {
  const trimmed = query.trim();
  if (!/^\d+$/.test(trimmed)) return books; // not a bare integer — nothing to promote

  const targetId = parseInt(trimmed, 10);
  const exactIdx = books.findIndex((b) => b.id === targetId);

  if (exactIdx <= 0) return books; // already first or not found
  const promoted = books[exactIdx];
  const rest = [...books];
  rest.splice(exactIdx, 1);
  return [promoted, ...rest];
}
