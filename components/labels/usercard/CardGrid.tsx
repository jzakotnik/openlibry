/**
 * The card as a grid of dropdowns, in the shape of the printed card.
 */

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { t } from "@/lib/i18n";
import {
  CARD_CONTENTS,
  CARD_SIZES,
  CardContent,
  UserCardLayout,
} from "@/lib/labels/userCard";

interface CardGridProps {
  layout: UserCardLayout;
  invalid: CardContent[];
  onChange: (row: number, column: number, content: CardContent) => void;
}

export default function CardGrid({ layout, invalid, onChange }: CardGridProps) {
  const size = CARD_SIZES[layout.size];

  return (
    <div
      className="grid grid-cols-3 gap-1 rounded-lg border p-1 w-full"
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
      data-cy="user-card-grid"
    >
      {layout.cells.map((line, row) =>
        line.map((value, column) => (
          <div
            key={`${row}-${column}`}
            className={`flex items-center justify-center rounded border border-dashed min-w-0 p-0.5 ${
              invalid.includes(value)
                ? "border-destructive bg-destructive/10"
                : value !== "none"
                  ? "bg-primary/5"
                  : ""
            }`}
          >
            <Select
              value={value}
              onValueChange={(v) => onChange(row, column, v as CardContent)}
            >
              <SelectTrigger
                size="sm"
                className="w-full min-w-0 bg-background text-xs px-2"
                aria-label={t("userCardEditor.boxLabel", {
                  row: row + 1,
                  column: column + 1,
                })}
                data-cy={`user-card-cell-${row}-${column}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CARD_CONTENTS.map((content) => (
                  <SelectItem key={content} value={content}>
                    {t(`userCardEditor.contents.${content}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )),
      )}
    </div>
  );
}
