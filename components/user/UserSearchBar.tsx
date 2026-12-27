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
import { RotateCcw, Search, UserPlus } from "lucide-react";
import { ChangeEvent } from "react";

const ALL_GRADES = "__all__";

interface UserSearchBarProps {
  searchValue: string;
  onSearchChange: (e: ChangeEvent<HTMLInputElement>) => void;
  grades: string[];
  grade: string;
  onGradeChange: (grade: string) => void;
  onlyOverdue: boolean;
  onOnlyOverdueChange: (onlyOverdue: boolean) => void;
  onCreateUser: () => void;
}

/** Search and filters of the user list, always visible. */
export default function UserSearchBar({
  searchValue,
  onSearchChange,
  grades,
  grade,
  onGradeChange,
  onlyOverdue,
  onOnlyOverdueChange,
  onCreateUser,
}: UserSearchBarProps) {
  // Keep the chosen grade listed even after its last user was promoted
  const options = new Set(grade ? [...grades, grade] : grades);
  const sortedGrades = [...options].sort((a, b) => {
    const numA = parseInt(a);
    const numB = parseInt(b);
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return a.localeCompare(b);
  });

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/10 bg-card/90 px-3 py-2.5 shadow-[0_4px_20px_hsl(var(--primary)/0.08)] backdrop-blur-xl">
      <div className="relative min-w-[200px] flex-1">
        <Search
          size={18}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/50"
        />
        <Input
          type="text"
          value={searchValue}
          onChange={onSearchChange}
          placeholder={t("userSearchBar.placeholder")}
          aria-label={t("userSearchBar.ariaLabel")}
          data-cy="rental_input_searchuser"
          className="pl-9"
        />
      </div>

      <Select
        value={grade || ALL_GRADES}
        onValueChange={(v) => onGradeChange(v === ALL_GRADES ? "" : v)}
      >
        <SelectTrigger
          className="min-w-[160px] rounded-lg border-primary/20"
          aria-label={t("userSearchFilters.grade")}
          data-cy="user-filter-grade-select"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL_GRADES}>
            {t("userSearchFilters.allGrades")}
          </SelectItem>
          {sortedGrades.map((g) => (
            <SelectItem
              key={g}
              value={g}
              data-cy={`user-filter-grade-option-${g}`}
            >
              {t("userSearchFilters.gradeChipPrefix")} {g}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <Checkbox
          checked={onlyOverdue}
          onCheckedChange={(v) => onOnlyOverdueChange(v === true)}
          data-cy="user-filter-overdue-toggle"
        />
        {t("userSearchFilters.onlyOverdue")}
      </Label>

      {(grade || onlyOverdue) && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            onGradeChange("");
            onOnlyOverdueChange(false);
          }}
          className="gap-1.5 text-muted-foreground"
          data-cy="user-filter-reset-button"
        >
          <RotateCcw size={14} />
          {t("userSearchFilters.reset")}
        </Button>
      )}

      <Button
        type="button"
        onClick={onCreateUser}
        className="ml-auto gap-2"
        data-cy="user_search_new_user_button"
      >
        <UserPlus size={16} />
        {t("userSearchBar.newUser")}
      </Button>
    </div>
  );
}
