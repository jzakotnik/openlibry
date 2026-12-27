import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";
import { GraduationCap, Trash2 } from "lucide-react";
import { useState } from "react";

interface UserSelectionBarProps {
  selectedCount: number;
  totalUsers: number;
  /** Users the search and filters show, including rows beyond the drawn ones */
  matchingUsers: number;
  searchText: string;
  grade: string;
  onlyOverdue: boolean;
  onSelectAll: (select: boolean) => void;
  onIncreaseGrade: () => void;
  onDeleteUsers: () => void;
}

/**
 * Header of the user list: the "select all" checkbox and, once users are
 * selected, the actions for them.
 */
export default function UserSelectionBar({
  selectedCount,
  totalUsers,
  matchingUsers,
  searchText,
  grade,
  onlyOverdue,
  onSelectAll,
  onIncreaseGrade,
  onDeleteUsers,
}: UserSelectionBarProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const hasSelection = selectedCount > 0;
  const allListed = hasSelection && selectedCount === matchingUsers;

  if (matchingUsers === 0) return null;

  // Say in words whom the actions will hit. The selection never holds users
  // the search or filters hide.
  const scope = () => {
    if (selectedCount === totalUsers) return t("userSelectionBar.scopeAll");
    if (!allListed) return t("userSelectionBar.scopeSome");
    if (searchText.trim()) return t("userSelectionBar.scopeSearch");
    if (grade && onlyOverdue)
      return t("userSelectionBar.scopeGradeOverdue", { grade });
    if (grade) return t("userSelectionBar.scopeGrade", { grade });
    if (onlyOverdue) return t("userSelectionBar.scopeOverdue");
    return t("userSelectionBar.scopeSearch");
  };

  return (
    <div
      className="flex min-h-12 flex-wrap items-center gap-3 px-2 pb-2"
      data-cy={hasSelection ? "user_selection_bar" : undefined}
    >
      <Checkbox
        id="user-select-all"
        checked={allListed ? true : hasSelection ? "indeterminate" : false}
        onCheckedChange={() => onSelectAll(!allListed)}
        disabled={matchingUsers === 0}
        data-cy="user_select_all_button"
      />

      {hasSelection ? (
        <>
          <span className="text-sm font-semibold">
            <span data-cy="user_selected_count">{selectedCount}</span>{" "}
            {t("userSelectionBar.selected")}{" "}
            <span data-cy="user_selection_scope">{scope()}</span>
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={onIncreaseGrade}
              className="gap-2"
              data-cy="user_action_increase_grade"
            >
              <GraduationCap size={16} />
              {t("userSelectionBar.increaseGrade")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmDelete(true)}
              className="gap-2 text-destructive hover:text-destructive"
              data-cy="user_action_delete"
            >
              <Trash2 size={16} />
              {t("userSelectionBar.delete", { count: selectedCount })}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onSelectAll(false)}
              data-cy="user_deselect_button"
            >
              {t("userSelectionBar.deselect")}
            </Button>
          </div>
        </>
      ) : (
        <Label htmlFor="user-select-all" className="cursor-pointer text-sm">
          {t("userSelectionBar.selectAll", { count: matchingUsers })}
        </Label>
      )}

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("userSelectionBar.confirmTitle", { count: selectedCount })}
            </DialogTitle>
            <DialogDescription>
              {t("userSelectionBar.confirmText", { scope: scope() })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" data-cy="user_delete_cancel">
                {t("userSelectionBar.cancel")}
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirmDelete(false);
                onDeleteUsers();
              }}
              data-cy="user_delete_confirm"
            >
              {t("userSelectionBar.confirmButton", { count: selectedCount })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
