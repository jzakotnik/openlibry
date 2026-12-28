import { serializeBook } from "@/lib/utils/serialize";
import { parseIdParam } from "@/lib/utils/apiValidation";
import BookEditForm from "@/components/book/BookEditForm";
import UnsavedChangesDialog from "@/components/book/edit/UnsavedChangesDialog";
import Layout from "@/components/layout/Layout";
import { getBook } from "@/entities/book";
import { BookType } from "@/entities/BookType";
import { prisma } from "@/entities/db";
import { UserType } from "@/entities/UserType";
import { getAllUsers } from "@/entities/user";
import { useBookEditor } from "@/hooks/useBookEditor";
import { getRentalConfig } from "@/lib/config/rentalConfig";
import {
  getDeleteSafetySeconds,
  getUniqueTopics,
} from "@/lib/utils/getUniqueTopics";
import { useRouter } from "next/router";
import { GetServerSidePropsContext } from "next/types";

interface BookDetailProps {
  book: BookType;
  topics: string[];
  deleteSafetySeconds: number;
  users: UserType[];
  rentalDays: number;
}

export default function BookDetail({
  book,
  topics,
  deleteSafetySeconds,
  users,
  rentalDays,
}: BookDetailProps) {
  const router = useRouter();

  if (!router.query.bookid) {
    return (
      <Layout>
        <p className="text-muted-foreground">ID not found</p>
      </Layout>
    );
  }

  const editor = useBookEditor({ kind: "edit", book });

  return (
    <Layout>
      <UnsavedChangesDialog
        open={editor.leaveGuard.open}
        onStay={editor.leaveGuard.stay}
        onLeave={editor.leaveGuard.leave}
      />
      <BookEditForm
        book={editor.bookData}
        setBookData={editor.setBookData}
        isNewBook={false}
        deleteBook={editor.handleDelete}
        deleteSafetySeconds={deleteSafetySeconds}
        saveBook={editor.handleSave}
        topics={topics}
        antolinResults={editor.antolinResults}
        isSaving={editor.isSaving}
        lending={{ users, savedBook: book, rentalDays }}
      />
    </Layout>
  );
}

export async function getServerSideProps(context: GetServerSidePropsContext) {
  const deleteSafetySeconds = getDeleteSafetySeconds();

  const bookId = parseIdParam(context.query.bookid);
  if (bookId === null) return { notFound: true };

  const dbbook = await getBook(prisma, bookId);
  if (!dbbook) {
    return { notFound: true };
  }

  const book = serializeBook(dbbook);
  if (!("id" in book) || !book.id) {
    return { notFound: true };
  }

  const topics = await getUniqueTopics(prisma);

  // only what the borrower search needs
  const users = (await getAllUsers(prisma)).map(
    ({ id, firstName, lastName, schoolGrade, active }) => ({
      id,
      firstName,
      lastName,
      schoolGrade,
      active,
    }),
  );
  const { rentalDays } = getRentalConfig();

  return {
    props: { book, topics, deleteSafetySeconds, users, rentalDays },
  };
}
