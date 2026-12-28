import { Badge } from "@/components/ui/badge";
import { t } from "@/lib/i18n";

/**
 * Marker on the cover of a book that is listed in Antolin. Deliberately our own
 * design: the official logo is a trademark of Westermann.
 */
export default function AntolinBadge({ grade }: { grade: string }) {
  const label = grade
    ? t("bookEditForm.antolinBadgeGrade", { grade })
    : t("bookEditForm.antolinBadge");

  return (
    <Badge
      className="absolute -top-2 -right-2 px-2.5 py-1 text-xs font-bold shadow-md ring-2 ring-card"
      title={label}
      aria-label={label}
      data-cy="antolin-badge"
    >
      Antolin
    </Badge>
  );
}
