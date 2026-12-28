import { serializeUser, toRentalRow } from "@/lib/utils/serialize";
import Layout from "@/components/layout/Layout";
import NewUserDialog from "@/components/user/NewUserDialog";
import UserAdminList from "@/components/user/UserAdminList";
import UserSearchBar from "@/components/user/UserSearchBar";
import UserSelectionBar from "@/components/user/UserSelectionBar";
import { RentalsUserType } from "@/entities/RentalsUserType";
import { UserType } from "@/entities/UserType";
import { getRentedBooksWithUsers } from "@/entities/book";
import { prisma } from "@/entities/db";
import { getAllUsers } from "@/entities/user";
import { t } from "@/lib/i18n";
import getMaxId, { increaseNumberInString } from "@/lib/utils/id";
import { filterUsers, keepListedUsersChecked } from "@/lib/utils/searchUtils";
import { listUserImageIds } from "@/lib/utils/userImage";
import { useRouter } from "next/router";
import { ChangeEvent, useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

/** Rows drawn at first, and added by each "show more" */
const USER_PAGE_SIZE = 50;

interface UsersPageProps {
  users: UserType[];
  rentals: RentalsUserType[];
  photoUserIds: number[];
}

export default function UsersPage({
  users,
  rentals,
  photoUserIds,
}: UsersPageProps) {
  const [searchText, setSearchText] = useState("");
  const [grade, setGrade] = useState("");
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [showNewUserDialog, setShowNewUserDialog] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  const [renderLimit, setRenderLimit] = useState(USER_PAGE_SIZE);

  const router = useRouter();

  // NOTE: "fällig?" and "klasse?" are NOT display strings, they are
  // filter-query tokens parsed by filterUsers(). Do not translate them.
  const combinedSearchString = useMemo(() => {
    return [
      searchText,
      onlyOverdue ? "fällig?" : "",
      grade ? `klasse?${grade}` : "",
    ]
      .filter(Boolean)
      .join(" ");
  }, [searchText, onlyOverdue, grade]);

  // All matches, not only the rows that are drawn
  const filteredUsers = useMemo(
    () => filterUsers(users, combinedSearchString, rentals, false)[0],
    [users, combinedSearchString, rentals],
  );

  // Unselect users the search or filters no longer show
  const [prevFilteredUsers, setPrevFilteredUsers] = useState(filteredUsers);
  if (filteredUsers !== prevFilteredUsers) {
    setPrevFilteredUsers(filteredUsers);
    setRenderLimit(USER_PAGE_SIZE);
    setChecked(keepListedUsersChecked(checked, filteredUsers));
  }

  const handleSearchChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setSearchText(e.target.value);
  }, []);

  const handleCreateUser = useCallback(
    (autoID: boolean, proposedID: number) => {
      setIsCreatingUser(true);

      const user: UserType = {
        firstName: "",
        lastName: "",
        active: true,
      };
      if (!autoID) user.id = proposedID;

      fetch("/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(user),
      })
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data?.result || `Server error: ${res.status}`);
          }
          return data;
        })
        .then((data) => {
          setIsCreatingUser(false);
          router.push(`user/${data.id}`);
        })
        .catch((error) => {
          console.error("Error creating user:", error);
          setIsCreatingUser(false);
          toast.error(
            error instanceof Error && error.message
              ? error.message
              : t("userPage.toastUserCreateFailed"),
          );
        });
    },
    [router],
  );

  const selectedCount = Object.values(checked).filter(Boolean).length;

  const handleSelectAll = useCallback(
    (select: boolean) => {
      setChecked(
        Object.fromEntries(
          filteredUsers.map((user) => [user.id!.toString(), select]),
        ),
      );
    },
    [filteredUsers],
  );

  const handleIncreaseGrade = useCallback(() => {
    const updatedUserIDs = users
      .filter((u) => checked[u.id!])
      .map((u) => ({
        id: u.id,
        grade: increaseNumberInString(u.schoolGrade),
        oldGrade: u.schoolGrade,
      }))
      // skip users without a numeric grade (empty or e.g. "Eichhörnchen"),
      // the API only accepts string grades and nothing needs to change
      .filter((u) => typeof u.grade === "string" && u.grade !== u.oldGrade)
      .map(({ id, grade }) => ({ id, grade }));

    fetch("/api/batch/grade", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedUserIDs),
    })
      .then((res) => res.json())
      .then(() => {
        toast.success(t("userPage.toastGradeIncreased"));
        router.push("user");
      });
  }, [users, checked, router]);

  const handleDeleteUsers = useCallback(() => {
    const userIdsToDelete = users
      .filter((u) => checked[u.id!])
      .map((u) => u.id);

    fetch("/api/batch/user", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(userIdsToDelete),
    })
      .then((res) => res.json())
      .then(() => {
        toast.success(t("userPage.toastUsersDeleted"));
        router.push("user");
      });
  }, [users, checked, router]);

  const uniqueGrades = useMemo(() => {
    // Grades are matched case-insensitively, so list "4a" and "4A" once
    const grades = new Set<string>();
    users.forEach((user) => {
      if (user.schoolGrade) grades.add(user.schoolGrade.toLowerCase());
    });
    return Array.from(grades);
  }, [users]);

  return (
    <Layout>
      <NewUserDialog
        open={showNewUserDialog}
        setOpen={setShowNewUserDialog}
        maxUserID={getMaxId(users) + 1}
        onCreate={(idAuto, idValue) => {
          handleCreateUser(idValue, idAuto);
          setShowNewUserDialog(false);
        }}
      />

      <div className="mx-auto max-w-screen-lg px-4 py-6 sm:px-6">
        <div className="space-y-4">
          <UserSearchBar
            searchValue={searchText}
            onSearchChange={handleSearchChange}
            grades={uniqueGrades}
            grade={grade}
            onGradeChange={setGrade}
            onlyOverdue={onlyOverdue}
            onOnlyOverdueChange={setOnlyOverdue}
            onCreateUser={() => setShowNewUserDialog(true)}
          />

          <div className="rounded-2xl border border-primary/[0.08] bg-card/50 p-2 backdrop-blur-sm sm:p-3">
            <UserSelectionBar
              selectedCount={selectedCount}
              totalUsers={users.length}
              matchingUsers={filteredUsers.length}
              searchText={searchText}
              grade={grade}
              onlyOverdue={onlyOverdue}
              onSelectAll={handleSelectAll}
              onIncreaseGrade={handleIncreaseGrade}
              onDeleteUsers={handleDeleteUsers}
            />
            <UserAdminList
              users={users}
              filteredUsers={filteredUsers}
              rentals={rentals}
              photoUserIds={photoUserIds}
              searchString={combinedSearchString}
              checked={checked}
              setChecked={setChecked}
              renderLimit={renderLimit}
              onShowMore={() => setRenderLimit((n) => n + USER_PAGE_SIZE)}
            />
          </div>
        </div>
      </div>
    </Layout>
  );
}

export async function getServerSideProps() {
  const [allUsers, allRentals, photoUserIds] = await Promise.all([
    getAllUsers(prisma),
    getRentedBooksWithUsers(prisma),
    listUserImageIds(),
  ]);

  const users = allUsers.map(serializeUser);

  const rentals = allRentals.map(toRentalRow);

  return { props: { users, rentals, photoUserIds } };
}
