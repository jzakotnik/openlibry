/**
 * /reports/labels/usercard
 *
 * Create user ID cards in one place: who gets one, what is on it, how many per
 * A4 page. ?id=5 preselects that user.
 */

import { ArrowLeft, Printer } from "lucide-react";
import type { GetServerSideProps } from "next";
import { useRouter } from "next/router";
import { ReactNode, useState } from "react";

import CardDesign from "@/components/labels/usercard/CardDesign";
import CardPreview from "@/components/labels/usercard/CardPreview";
import UserPicker from "@/components/labels/usercard/UserPicker";
import Layout from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prisma } from "@/entities/db";
import { getAllUsersOrderById } from "@/entities/user";
import { LOCALE, t } from "@/lib/i18n";
import {
  CARD_SIZES,
  CardsPerPage,
  DEFAULT_USER_CARD,
  UserCardLayout,
} from "@/lib/labels/userCard";
import {
  CardSelection,
  CardUser,
  selectionQuery,
  selectUsers,
} from "@/lib/labels/userCardSelection";

interface UserCardPageProps {
  users: CardUser[];
  preselected: number | null;
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default function UserCardPage({
  users,
  preselected,
}: UserCardPageProps) {
  const router = useRouter();
  const [layout, setLayout] = useState<UserCardLayout>(DEFAULT_USER_CARD);
  const [selection, setSelection] = useState<CardSelection>(
    preselected ? { mode: "single", ids: [preselected] } : { mode: "all" },
  );
  const selected = selectUsers(users, selection);
  const pages = Math.ceil(selected.length / layout.perPage);

  const change = (changes: Partial<UserCardLayout>) =>
    setLayout((prev) => ({ ...prev, ...changes }));

  const createPdf = () => {
    const params = new URLSearchParams({
      ...selectionQuery(users, selection),
      layout: JSON.stringify(layout),
    });
    window.open(`/api/report/userlabels?${params}`, "_blank");
  };

  return (
    <Layout>
      <div className="mx-auto max-w-5xl px-4 py-6 space-y-6">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/reports")}
            data-cy="back-to-reports"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            {t("userCardEditor.back")}
          </Button>
          <h1 className="text-xl font-semibold">{t("userCardEditor.title")}</h1>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          <div className="space-y-4">
            <Step title={t("userCardEditor.stepWho")}>
              <UserPicker
                users={users}
                selection={selection}
                onChange={setSelection}
              />
            </Step>

            <Step title={t("userCardEditor.stepContent")}>
              <CardDesign layout={layout} onChange={change} />
            </Step>

            <Step title={t("userCardEditor.stepPerPage")}>
              <div className="flex gap-2">
                {Object.keys(CARD_SIZES).map((key) => {
                  const perPage = Number(key) as CardsPerPage;
                  const { width, height } = CARD_SIZES[perPage];
                  return (
                    <Button
                      key={key}
                      className="h-auto flex-col py-2"
                      variant={
                        layout.perPage === perPage ? "default" : "outline"
                      }
                      aria-pressed={layout.perPage === perPage}
                      onClick={() => change({ perPage })}
                      data-cy={`user-card-per-page-${key}`}
                    >
                      <span>
                        {t("userCardEditor.cards", { count: perPage })}
                      </span>
                      <span className="text-xs font-normal">
                        {(width / 10).toLocaleString(LOCALE)} ×{" "}
                        {(height / 10).toLocaleString(LOCALE)} cm
                      </span>
                    </Button>
                  );
                })}
              </div>
            </Step>

            <p className="text-sm" data-cy="user-card-summary">
              {t("userCardEditor.summary", {
                count: selected.length,
                pages,
              })}
              {selected.length > 0 && (
                <span className="text-muted-foreground">
                  {" "}
                  {selected
                    .slice(0, 5)
                    .map((u) => `${u.firstName} ${u.lastName}`)
                    .join(", ")}
                  {selected.length > 5 && " …"}
                </span>
              )}
            </p>
            <Button
              className="w-full"
              size="lg"
              onClick={createPdf}
              disabled={selected.length === 0}
              data-cy="user-card-print"
            >
              <Printer className="h-4 w-4 mr-2" />
              {t("userCardEditor.createPdf")}
            </Button>
          </div>

          <div className="md:sticky md:top-4">
            <Step title={t("userCardEditor.preview")}>
              <CardPreview layout={layout} />
            </Step>
          </div>
        </div>
      </div>
    </Layout>
  );
}

export const getServerSideProps: GetServerSideProps<UserCardPageProps> = async (
  context,
) => {
  const allUsers = (await getAllUsersOrderById(prisma)) ?? [];
  // Only what the page shows, no e-mail addresses in the page source
  const users = allUsers.map((u) => ({
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    schoolGrade: u.schoolGrade ?? "",
    createdAt: u.createdAt.getTime(),
  }));
  const id = Number(context.query.id);
  return {
    props: { users, preselected: users.some((u) => u.id === id) ? id : null },
  };
};
