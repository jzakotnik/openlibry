/**
 * "What is on the card?" – tick what should be printed.
 */

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";
import { CARD_LINES, CardLine, UserCardLayout } from "@/lib/labels/userCard";

interface CardDesignProps {
  layout: UserCardLayout;
  onChange: (changes: Partial<UserCardLayout>) => void;
}

function Tick({
  id,
  label,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={`user-card-${id}`}
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
      />
      <Label htmlFor={`user-card-${id}`}>{label}</Label>
    </div>
  );
}

export default function CardDesign({ layout, onChange }: CardDesignProps) {
  const toggleLine = (line: CardLine, checked: boolean) =>
    onChange({
      lines: CARD_LINES.filter((l) =>
        l === line ? checked : layout.lines.includes(l),
      ),
    });

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="user-card-heading">{t("userCardEditor.heading")}</Label>
        <div className="flex gap-2">
          <Input
            id="user-card-heading"
            value={layout.heading}
            maxLength={60}
            placeholder={t("userCardEditor.headingPlaceholder")}
            onChange={(e) => onChange({ heading: e.target.value })}
          />
          <Input
            type="color"
            className="w-14 p-1"
            value={layout.headerColor}
            onChange={(e) => onChange({ headerColor: e.target.value })}
            aria-label={t("userCardEditor.headerColor")}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {CARD_LINES.map((line) => (
          <Tick
            key={line}
            id={line}
            label={t(`userCardEditor.fields.${line}`)}
            checked={layout.lines.includes(line)}
            onChange={(checked) => toggleLine(line, checked)}
          />
        ))}
        {(["photo", "barcode", "background"] as const).map((key) => (
          <Tick
            key={key}
            id={key}
            label={t(`userCardEditor.fields.${key}`)}
            checked={layout[key]}
            onChange={(checked) => onChange({ [key]: checked })}
          />
        ))}
      </div>
    </div>
  );
}
