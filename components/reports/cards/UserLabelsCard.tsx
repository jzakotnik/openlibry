/**
 * Card on the Reports page that navigates to /reports/labels/usercard.
 */

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { t } from "@/lib/i18n";
import { useRouter } from "next/router";

type UserLabelsCardProps = {
  title: string;
  subtitle: string;
};

export default function UserLabelsCard({
  title,
  subtitle,
}: UserLabelsCardProps) {
  const router = useRouter();

  return (
    <Card
      className="overflow-hidden border-0 shadow-[0_1px_3px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.04)] hover:shadow-[0_4px_16px_rgba(0,0,0,0.10),0_8px_24px_rgba(0,0,0,0.06)] hover:-translate-y-0.5 transition-all duration-200"
      data-cy="user-labels-card"
    >
      <div className="h-1 w-full bg-gradient-to-r from-secondary to-secondary/50" />
      <CardHeader className="pb-2">
        <CardTitle
          className="text-lg text-muted-foreground"
          data-cy="user-labels-title"
        >
          {title}
        </CardTitle>
        {subtitle && <CardDescription>{subtitle}</CardDescription>}
      </CardHeader>
      <CardContent>
        <Button
          variant="outline"
          className="w-full"
          onClick={() => router.push("/reports/labels/usercard")}
          data-cy="user-labels-generate-button"
        >
          {t("userLabelsCard.createCards")}
        </Button>
      </CardContent>
    </Card>
  );
}
