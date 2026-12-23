import Layout from "@/components/layout/Layout";
import NewUserDialog from "@/components/user/NewUserDialog";
import UserAdminList from "@/components/user/UserAdminList";
import UserSearchBar from "@/components/user/UserSearchBar";
import UserSearchFilters from "@/components/user/UserSearchFilters";
import { RentalsUserType } from "@/entities/RentalsUserType";
import { UserType } from "@/entities/UserType";
import { getRentedBooksWithUsers } from "@/entities/book";
import { prisma } from "@/entities/db";
import { getAllUsers } from "@/entities/user";
import { t } from "@/lib/i18n";
import { convertDateToDayString } from "@/lib/utils/dateutils";
import getMaxId, { increaseNumberInString } from "@/lib/utils/id";
import { filterUsers, keepListedUsersChecked } from "@/lib/utils/searchUtils";
import dayjs from "dayjs";
import { useRouter } from "next/router";
import { ChangeEvent, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

const USER_RENDER_LIMIT = 50;

interface UsersPageProps {
  users: UserType[];
  rentals: RentalsUserType[];
}

export default function UsersPage({ users, rentals }: UsersPageProps) {
  const [searchText, setSearchText] = useState("");
  const [filterString, setFilterString] = useState("");
  const [isCreatingUser, setIsCreatingUser] = useState(false);
  const [showNewUserDialog, setShowNewUserDialog] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [showDetailSearch, setShowDetailSearch] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const router = useRouter();

  const combinedSearchString = useMemo(() => {
    return [searchText, filterString].filter(Boolean).join(" ");
  }, [searchText, filterString]);

  // All matches, not only the USER_RENDER_LIMIT rows that are drawn
  const filteredUsers = useMemo(
    () => filterUsers(users, combinedSearchString, rentals, false)[0],
    [users, combinedSearchString, rentals],
  );

  // Unselect users the search or filters no longer show
  const [prevFilteredUsers, setPrevFilteredUsers] = useState(filteredUsers);
  if (filteredUsers !== prevFilteredUsers) {
    setPrevFilteredUsers(filteredUsers);
    setChecked(keepListedUsersChecked(checked, filteredUsers));
  }

  useEffect(() => {
    if (!confirmDelete) return;
    const timer = setTimeout(() => setConfirmDelete(false), 5000);
    return () => clearTimeout(timer);
  }, [confirmDelete]);

  useEffect(() => {
    setConfirmDelete(false);
  }, [checked]);

  const handleSearchChange = useCallback(
    (e: ChangeEvent<HTMLTextAreaElement>) => {
      setSearchText(e.target.value);
    },
    [],
  );

  const handleFilterChange = useCallback((filter: string) => {
    setFilterString(filter);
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

  const handleSelectAll = useCallback(() => {
    const hasSelection = Object.values(checked).some(Boolean);
    const newChecked = filteredUsers.reduce<Record<string, boolean>>(
      (acc, user) => {
        if (user.id !== undefined) {
          acc[user.id.toString()] = !hasSelection;
        }
        return acc;
      },
      {},
    );
    setChecked(newChecked);
  }, [filteredUsers, checked]);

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
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }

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
        setConfirmDelete(false);
        router.push("user");
      })
      .catch(() => setConfirmDelete(false));
  }, [users, checked, confirmDelete, router]);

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
          <div className="flex justify-center">
            <UserSearchBar
              searchValue={searchText}
              onSearchChange={handleSearchChange}
              onToggleSettings={() => setShowDetailSearch(!showDetailSearch)}
              showSettings={showDetailSearch}
              onSelectAll={handleSelectAll}
              onCreateUser={() => setShowNewUserDialog(true)}
              checked={checked}
              totalUsers={users.length}
              matchingUsers={filteredUsers.length}
              onIncreaseGrade={handleIncreaseGrade}
              onDeleteUsers={handleDeleteUsers}
              confirmDelete={confirmDelete}
              settingsContent={
                <UserSearchFilters
                  grades={uniqueGrades}
                  onFilterChange={handleFilterChange}
                />
              }
            />
          </div>

          <div className="rounded-2xl border border-primary/[0.08] bg-card/50 p-2 backdrop-blur-sm sm:p-3">
            <UserAdminList
              users={users}
              filteredUsers={filteredUsers}
              rentals={rentals}
              searchString={combinedSearchString}
              checked={checked}
              setChecked={setChecked}
              renderLimit={USER_RENDER_LIMIT}
            />
          </div>
        </div>
      </div>
    </Layout>
  );
}

export async function getServerSideProps() {
  const [allUsers, allRentals] = await Promise.all([
    getAllUsers(prisma),
    getRentedBooksWithUsers(prisma),
  ]);

  const users = allUsers.map((u) => {
    const newUser = { ...u } as any;
    newUser.createdAt = convertDateToDayString(u.createdAt);
    newUser.updatedAt = convertDateToDayString(u.updatedAt);
    return newUser;
  });

  const rentals = allRentals.map((r) => {
    const due = dayjs(r.dueDate);
    const diff = dayjs().diff(due, "days");
    return {
      id: r.id,
      title: r.title,
      lastName: r.user?.lastName ?? null,
      firstName: r.user?.firstName ?? null,
      remainingDays: diff,
      dueDate: convertDateToDayString(due.toDate()),
      renewalCount: r.renewalCount,
      userid: r.user?.id ?? null,
    };
  });

  return { props: { users, rentals } };
}
