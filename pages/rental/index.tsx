import Layout from "@/components/layout/Layout";
import BookRentalList from "@/components/rental/BookRentalList";
import UserRentalList from "@/components/rental/UserRentalList";
import { BookType } from "@/entities/BookType";
import { RentalsUserType } from "@/entities/RentalsUserType";
import { UserType } from "@/entities/UserType";
import { reconnectPrisma } from "@/entities/db";
import { getRentalConfig } from "@/lib/config/rentalConfig";
import { getSearchConfig } from "@/lib/config/searchConfig";
import { t } from "@/lib/i18n";
import { getBookFromID } from "@/lib/utils/lookups";
import { extendBookApi } from "@/lib/utils/rentalUtils";
import { GetServerSideProps, GetServerSidePropsContext } from "next";
import { useRef, useState } from "react";
import { toast } from "sonner";
import useSWR from "swr";
import {
  conditionalFetcher as fetcher,
  forgetCachedResponse,
  updateCachedResponse,
} from "@/lib/utils/conditionalFetch";
import { applyRentalPatch } from "@/lib/utils/rentalPatch";

const USER_RENDER_LIMIT = 50;
const BOOK_RENDER_LIMIT = 100;

// The lists are not part of the server props. The page loads them from
// /api/rental (SWR, ETag-cached) on mount and keeps them in the SWR cache, so a
// client-side navigation back to this page does not download them again.
interface RentalPropsType {
  extensionDays: number;
  maxExtensions: number;
  bookSortBy: string;
  exactIdFirst: boolean;
}


const NO_BOOKS: Array<BookType> = [];
const NO_USERS: Array<UserType> = [];
const NO_RENTALS: Array<RentalsUserType> = [];

export default function Rental({
  extensionDays,
  maxExtensions,
  bookSortBy,
  exactIdFirst,
}: RentalPropsType) {
  const [userExpanded, setUserExpanded] = useState<number | false>(false);

  const bookFocusRef = useRef<HTMLInputElement>(null);
  const handleBookSearchSetFocus = () => {
    bookFocusRef.current?.focus({ preventScroll: true });
    bookFocusRef.current?.select();
  };

  const userFocusRef = useRef<HTMLInputElement>(null);
  const handleUserSearchSetFocus = () => {
    userFocusRef.current?.focus({ preventScroll: true });
    userFocusRef.current?.select();
  };

  // Rent/return requests in flight, by book id. A second click on the same
  // book while its request is pending is ignored; otherwise it sends a second
  // POST/DELETE that fails with "already rented" and shows an error toast.
  const inFlight = useRef(new Set<number>());
  // Polling is paused from the click until the response has been applied to the
  // local copy, so a poll cannot store an older ETag in the meantime. It is a
  // count, not a flag: with two requests in flight (two books in quick
  // succession) the one that finishes first must not resume polling while the
  // other is still pending.
  const pausedRequests = useRef(0);

  const { data, mutate } = useSWR("/api/rental", fetcher, {
    refreshInterval: 1000,
    isPaused: () => pausedRequests.current > 0,
  });

  const books = data?.books ?? NO_BOOKS;
  const users = data?.users ?? NO_USERS;
  const rentals = data?.rentals ?? NO_RENTALS;

  // Applies the changed objects from a rent/return response to the local copy
  // and stores the ETag of the new state with them. Returns false when the
  // response has no patch, so the caller refetches the whole list instead.
  const applyServerPatch = (res: Response, body: any): boolean => {
    const etag = res.headers.get("ETag");
    if (!body?.patch || !etag) return false;
    // Without a loaded list there is nothing to patch: refetch instead.
    if (!data) return false;
    const next = updateCachedResponse("/api/rental", etag, (current) =>
      applyRentalPatch(current ?? data, body.patch),
    );
    void mutate(next, { revalidate: false });
    return true;
  };

  const handleReturnBookButton = async (bookid: number, userid: number) => {
    if (inFlight.current.has(bookid)) return;
    inFlight.current.add(bookid);
    pausedRequests.current++;
    let patched = false;
    try {
      try {
        const res = await fetch(`/api/book/${bookid}/user/${userid}`, {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
        });

        if (!res.ok) {
          toast.error(t("rentalPage.serverReachableButFailed"));
        } else {
          const body = await res.json();
          patched = applyServerPatch(res, body);
          toast.success(
            t("rentalPage.bookReturned", {
              title: getBookFromID(bookid, books).title ?? "",
            }),
          );
          handleBookSearchSetFocus();
        }
      } catch {
        toast.error(t("rentalPage.serverUnreachable"));
      }
    } finally {
      pausedRequests.current--;
    }
    try {
      if (!patched) {
        // The local copy may be wrong while its ETag still matches the server
        // (a race in the previous write), and a 304 would keep it wrong. Force
        // a full fetch instead.
        forgetCachedResponse("/api/rental");
        await mutate();
      }
    } finally {
      inFlight.current.delete(bookid);
    }
  };

  const handleExtendBookButton = async (bookid: number, book: BookType) => {
    const result = await extendBookApi(bookid);

    if (result.status === "already_extended") {
      toast.warning(
        t("rentalPage.bookAlreadyMaxExtended", { title: book.title ?? "" }),
      );
      return;
    }
    if (result.status === "error") {
      toast.error(t("rentalPage.serverReachableButFailed"));
      return;
    }

    toast.success(t("rentalPage.bookExtended", { title: book.title ?? "" }));
    handleBookSearchSetFocus();
    // No need to use result.newDueDate here — SWR will refresh the data automatically
  };

  const handleRentBookButton = async (bookid: number, userid: number) => {
    if (inFlight.current.has(bookid)) return;
    inFlight.current.add(bookid);
    pausedRequests.current++;
    let patched = false;
    try {
      try {
        const res = await fetch(`/api/book/${bookid}/user/${userid}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });

        if (!res.ok) {
          toast.error(t("rentalPage.serverReachableButFailed"));
        } else {
          const body = await res.json();
          patched = applyServerPatch(res, body);
          toast.success(
            t("rentalPage.bookRented", {
              title: getBookFromID(bookid, books).title ?? "",
            }),
          );
          handleBookSearchSetFocus();
        }
      } catch {
        toast.error(t("rentalPage.serverUnreachable"));
      }
    } finally {
      pausedRequests.current--;
    }
    try {
      if (!patched) {
        // The local copy may be wrong while its ETag still matches the server
        // (a race in the previous write), and a 304 would keep it wrong. Force
        // a full fetch instead.
        forgetCachedResponse("/api/rental");
        await mutate();
      }
    } finally {
      inFlight.current.delete(bookid);
    }
  };

  return (
    <Layout>
      <div
        className="grid grid-cols-1 sm:grid-cols-2 gap-4 my-2 px-2"
        style={{ overflow: "visible" }}
        data-cy="rental_page_container"
      >
        <div style={{ overflow: "visible" }} data-cy="rental_user_column">
          <UserRentalList
            users={users}
            books={books}
            rentals={rentals}
            handleExtendBookButton={handleExtendBookButton}
            handleReturnBookButton={handleReturnBookButton}
            setUserExpanded={setUserExpanded}
            userExpanded={userExpanded}
            searchFieldRef={userFocusRef}
            handleBookSearchSetFocus={handleBookSearchSetFocus}
            extensionDurationDays={extensionDays}
            maxExtensions={maxExtensions}
            renderLimit={USER_RENDER_LIMIT}
          />
        </div>
        <div style={{ overflow: "visible" }} data-cy="rental_book_column">
          <BookRentalList
            books={books}
            users={users}
            handleExtendBookButton={handleExtendBookButton}
            handleReturnBookButton={handleReturnBookButton}
            handleRentBookButton={handleRentBookButton}
            userExpanded={userExpanded}
            searchFieldRef={bookFocusRef}
            handleUserSearchSetFocus={handleUserSearchSetFocus}
            extensionDurationDays={extensionDays}
            maxExtensions={maxExtensions}
            sortBy={bookSortBy}
            exactIdFirst={exactIdFirst}
            renderLimit={BOOK_RENDER_LIMIT}
          />
        </div>
      </div>
    </Layout>
  );
}

export const getServerSideProps: GetServerSideProps = async (
  context: GetServerSidePropsContext,
) => {
  if (process.env.NODE_ENV !== "production") {
    await reconnectPrisma();
  }

  context.res.setHeader(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  );
  context.res.setHeader("Pragma", "no-cache");
  context.res.setHeader("Expires", "0");

  const { extensionDays, maxExtensions } = getRentalConfig();
  const bookSortBy = process.env.RENTAL_SORT_BOOKS || "title_asc";

  return {
    props: {
      extensionDays,
      maxExtensions,
      bookSortBy,
      exactIdFirst: getSearchConfig().exactIdFirst,
    },
  };
};
