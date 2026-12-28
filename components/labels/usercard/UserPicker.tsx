/**
 * "Who gets a card?" – all users, one class, the newest ones or single persons.
 */

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { t } from "@/lib/i18n";
import type { CardSelection, CardUser } from "@/lib/labels/userCardSelection";
import { useState } from "react";

interface UserPickerProps {
  users: CardUser[];
  selection: CardSelection;
  onChange: (selection: CardSelection) => void;
}

const MODES = ["all", "class", "newest", "single"] as const;
const MAX_HITS = 8;

export default function UserPicker({
  users,
  selection,
  onChange,
}: UserPickerProps) {
  const [search, setSearch] = useState("");

  const classes = [...new Set(users.map((u) => u.schoolGrade))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const select = (mode: CardSelection["mode"]) => {
    if (mode === "class") onChange({ mode, schoolGrade: classes[0] ?? "" });
    else if (mode === "newest") onChange({ mode, count: 10 });
    else if (mode === "single") onChange({ mode, ids: [] });
    else onChange({ mode });
  };

  const chosen = selection.mode === "single" ? selection.ids : [];
  const toggle = (id: number) =>
    onChange({
      mode: "single",
      ids: chosen.includes(id)
        ? chosen.filter((c) => c !== id)
        : [...chosen, id],
    });

  // Chosen persons stay visible, followed by the search results
  const term = search.trim().toLowerCase();
  const hits = term
    ? users
        .filter(
          (u) =>
            !chosen.includes(u.id) &&
            (`${u.firstName} ${u.lastName}`.toLowerCase().includes(term) ||
              String(u.id) === term),
        )
        .slice(0, MAX_HITS)
    : [];
  const listed = [...users.filter((u) => chosen.includes(u.id)), ...hits];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {MODES.map((mode) => (
          <Button
            key={mode}
            size="sm"
            variant={selection.mode === mode ? "default" : "outline"}
            aria-pressed={selection.mode === mode}
            onClick={() => select(mode)}
            data-cy={`user-card-who-${mode}`}
          >
            {t(`userCardEditor.who.${mode}`)}
          </Button>
        ))}
      </div>

      {selection.mode === "class" &&
        (classes.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("userCardEditor.noClasses")}
          </p>
        ) : (
          <Select
            value={selection.schoolGrade}
            onValueChange={(schoolGrade) =>
              onChange({ mode: "class", schoolGrade })
            }
          >
            <SelectTrigger
              className="w-full"
              aria-label={t("userCardEditor.who.class")}
              data-cy="user-card-class"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {classes.map((schoolGrade) => {
                const count = users.filter(
                  (u) => u.schoolGrade === schoolGrade,
                ).length;
                return (
                  <SelectItem key={schoolGrade} value={schoolGrade}>
                    {schoolGrade} (
                    {t(
                      count === 1
                        ? "userCardEditor.onePerson"
                        : "userCardEditor.persons",
                      { count },
                    )}
                    )
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        ))}

      {selection.mode === "newest" && (
        <div className="flex items-center gap-2">
          <Label htmlFor="user-card-count">{t("userCardEditor.howMany")}</Label>
          <Input
            id="user-card-count"
            type="number"
            min={1}
            className="w-24"
            value={selection.count || ""}
            onChange={(e) =>
              onChange({ mode: "newest", count: Number(e.target.value) })
            }
            data-cy="user-card-count"
          />
        </div>
      )}

      {selection.mode === "single" && (
        <div className="space-y-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("userCardEditor.search")}
            aria-label={t("userCardEditor.search")}
            data-cy="user-card-search"
          />
          {listed.map((u) => (
            <div key={u.id} className="flex items-center gap-2">
              <Checkbox
                id={`user-card-user-${u.id}`}
                checked={chosen.includes(u.id)}
                onCheckedChange={() => toggle(u.id)}
              />
              <Label htmlFor={`user-card-user-${u.id}`}>
                {u.firstName} {u.lastName}
                <span className="text-muted-foreground">
                  {u.schoolGrade} · #{u.id}
                </span>
              </Label>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
