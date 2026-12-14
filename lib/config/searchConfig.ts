/**
 * Search behaviour that can be changed per installation.
 *
 * SEARCH_EXACT_ID_FIRST (default: on). When a search is only digits and a book
 * has exactly that ID, the book is shown first even if the text search did not
 * return it. Leading zeros are ignored, so "0001" finds book 1, as the scan page
 * already does. Set it to "false" to keep the plain text search.
 */
export interface SearchConfig {
  exactIdFirst: boolean;
}

export function getSearchConfig(): SearchConfig {
  return {
    exactIdFirst: process.env.SEARCH_EXACT_ID_FIRST !== "false",
  };
}
