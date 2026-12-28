import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { BookType } from "@/entities/BookType";
import { UserType } from "@/entities/UserType";
import { t } from "@/lib/i18n";
import { filterUsers } from "@/lib/utils/searchUtils";
import Link from "next/link";
import { Dispatch, useState } from "react";

const MAX_MATCHES = 8;

type BookBorrowerFieldProps = {
  users: UserType[];
  savedBook: BookType;
  book: BookType;
  setBookData: Dispatch<BookType>;
};

/** Shows who has a lent book, and lets you search for that person. */
const BookBorrowerField = ({
  users,
  savedBook,
  book,
  setBookData,
}: BookBorrowerFieldProps) => {
  const [search, setSearch] = useState("");
  const [changing, setChanging] = useState(false);

  const borrower = users.find((u) => u.id === book.userId);
  const showSearch = !borrower || changing;
  const matches = search.trim()
    ? filterUsers(
        users.filter((u) => u.active),
        search.trim(),
        [],
      )[0]
        .sort(
          (a, b) =>
            a.lastName.localeCompare(b.lastName) ||
            a.firstName.localeCompare(b.firstName),
        )
        .slice(0, MAX_MATCHES)
    : [];

  const close = () => {
    setChanging(false);
    setSearch("");
  };

  const grade = (user: UserType) =>
    user.schoolGrade
      ? t("bookEditForm.borrowerGrade", { grade: user.schoolGrade })
      : "";

  return (
    <div className="flex flex-col gap-1.5" data-cy="book-borrower">
      {savedBook.rentalStatus === "rented" &&
        !savedBook.userId &&
        !borrower && (
          <p
            role="alert"
            className="rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm"
          >
            {t("bookEditForm.borrowerMissing")}
          </p>
        )}
      <Label className="text-xs text-muted-foreground">
        {t("bookEditForm.borrowerLabel")}
      </Label>

      {showSearch ? (
        <div className="flex items-start gap-2">
          <Command
            shouldFilter={false}
            label={t("bookEditForm.borrowerLabel")}
            className="h-auto flex-1 rounded-lg border border-border"
          >
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder={t("bookEditForm.borrowerPlaceholder")}
              data-cy="book-borrower-search"
            />
            {search.trim() && (
              <CommandList>
                <CommandEmpty>{t("bookEditForm.borrowerNoMatch")}</CommandEmpty>
                {matches.map((user) => (
                  <CommandItem
                    key={user.id}
                    value={String(user.id)}
                    onSelect={() => {
                      setBookData({ ...book, userId: user.id });
                      close();
                    }}
                    data-cy={`book-borrower-option-${user.id}`}
                    className="justify-between"
                  >
                    <span>
                      {user.firstName} {user.lastName}
                    </span>
                    <span className="text-muted-foreground">{grade(user)}</span>
                  </CommandItem>
                ))}
              </CommandList>
            )}
          </Command>
          {borrower && (
            <Button type="button" variant="outline" onClick={close}>
              {t("bookEditForm.borrowerKeep")}
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted px-3 py-2">
          <span data-cy="book-borrower-name">
            <span className="font-medium">
              {borrower.firstName} {borrower.lastName}
            </span>
            {grade(borrower) && (
              <span className="text-muted-foreground">
                {" "}
                · {grade(borrower)}
              </span>
            )}
          </span>
          <span className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href={`/user/${borrower.id}`}>
                {t("bookEditForm.borrowerToUser")}
              </Link>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setChanging(true)}
              data-cy="book-borrower-change"
            >
              {t("bookEditForm.borrowerChange")}
            </Button>
          </span>
        </div>
      )}
    </div>
  );
};

export default BookBorrowerField;
