import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  CheckCheck,
  GraduationCap,
  MoreVertical,
  Search,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { ChangeEvent, ReactNode } from "react";

/* ------------------------------------------------------------------ */
/*  Action-button (icon-only with tooltip)                            */
/* ------------------------------------------------------------------ */
interface ActionButtonProps {
  icon: ReactNode;
  tooltip: string;
  onClick: () => void;
  active?: boolean;
  badgeCount?: number;
  "data-cy"?: string;
}

function ActionButton({
  icon,
  tooltip,
  onClick,
  active = true,
  badgeCount,
  ...rest
}: ActionButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onClick}
          className={cn(
            "relative h-9 w-9 transition-all duration-200 hover:scale-105",
            active ? "text-primary" : "text-muted-foreground",
          )}
          {...rest}
        >
          {icon}
          {badgeCount !== undefined && badgeCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-[0.6rem] font-semibold text-primary-foreground">
              {badgeCount}
            </span>
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <p>{tooltip}</p>
      </TooltipContent>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ */
/*  Main search bar                                                   */
/* ------------------------------------------------------------------ */
interface UserSearchBarProps {
  searchValue: string;
  onSearchChange: (e: ChangeEvent<HTMLTextAreaElement>) => void;
  onToggleSettings: () => void;
  showSettings: boolean;
  onSelectAll: () => void;
  onCreateUser: () => void;
  checked: Record<string, boolean>;
  totalUsers: number;
  matchingUsers: number;
  onIncreaseGrade: () => void;
  onDeleteUsers: () => void;
  confirmDelete: boolean;
  settingsContent?: ReactNode;
}

export default function UserSearchBar({
  searchValue,
  onSearchChange,
  onToggleSettings,
  showSettings,
  onSelectAll,
  onCreateUser,
  checked,
  totalUsers,
  matchingUsers,
  onIncreaseGrade,
  onDeleteUsers,
  confirmDelete,
  settingsContent,
}: UserSearchBarProps) {
  const selectedCount = Object.values(checked).filter(Boolean).length;
  const hasSelection = selectedCount > 0;

  // Say in words whom the batch actions will hit. The selection never holds
  // users the search or filters hide, so these three cases cover it.
  const selectionKey =
    selectedCount === totalUsers
      ? "userSearchBar.selectedAll"
      : selectedCount === matchingUsers
        ? "userSearchBar.selectedMatches"
        : "userSearchBar.selectedSome";

  return (
    <TooltipProvider delayDuration={300}>
      <div className="w-full max-w-[600px] space-y-2">
        {/* ── Main search row ── */}
        <div className="flex items-center gap-1 rounded-2xl border border-primary/10 bg-card/90 px-3 py-1.5 shadow-[0_4px_20px_hsl(var(--primary)/0.08)] backdrop-blur-xl transition-all duration-300 focus-within:shadow-lg hover:shadow-md">
          <Search
            size={20}
            className="ml-1 shrink-0 text-muted-foreground/50"
          />

          <Input
            type="text"
            value={searchValue}
            onChange={
              onSearchChange as unknown as React.ChangeEventHandler<HTMLInputElement>
            }
            placeholder={t("userSearchBar.placeholder")}
            aria-label={t("userSearchBar.ariaLabel")}
            data-cy="rental_input_searchuser"
            className="flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0"
          />

          <ActionButton
            icon={<SlidersHorizontal size={18} />}
            tooltip={t("userSearchBar.searchSettings")}
            onClick={onToggleSettings}
            active={showSettings}
            data-cy="user_search_settings_toggle"
          />

          <Separator orientation="vertical" className="mx-0.5 h-6" />

          <ActionButton
            icon={<CheckCheck size={18} />}
            tooltip={
              hasSelection
                ? t("userSearchBar.cancelSelection")
                : t("userSearchBar.selectAll", { total: matchingUsers })
            }
            onClick={onSelectAll}
            badgeCount={hasSelection ? selectedCount : undefined}
            data-cy="user_select_all_button"
          />

          <ActionButton
            icon={<UserPlus size={18} />}
            tooltip={t("userSearchBar.newUser")}
            onClick={onCreateUser}
            data-cy="user_search_new_user_button"
          />
        </div>

        {/* ── Selection action bar (slides in below) ── */}
        <Collapsible open={hasSelection}>
          <CollapsibleContent>
            <div
              className="flex items-center justify-between rounded-xl border border-primary/10 bg-primary/5 px-4 py-2"
              data-cy="user_selection_bar"
            >
              <div className="flex items-center gap-2">
                <Badge className="rounded-full" data-cy="user_selected_count">
                  {selectedCount}
                </Badge>
                <span
                  className="text-sm font-medium text-muted-foreground"
                  data-cy="user_selection_scope"
                >
                  {t(selectionKey, { total: totalUsers })}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onSelectAll}
                  className="ml-1 h-7 gap-1 px-2 text-xs text-muted-foreground"
                  data-cy="user_deselect_button"
                >
                  <X size={12} />
                  {t("userSearchBar.deselect")}
                </Button>
              </div>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground"
                    data-cy="user_actions_menu"
                  >
                    <MoreVertical size={18} />
                    <span className="sr-only">
                      {t("userSearchBar.actions")}
                    </span>
                  </Button>
                </DropdownMenuTrigger>

                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuItem
                    onClick={onIncreaseGrade}
                    className="gap-3 text-primary"
                    data-cy="user_action_increase_grade"
                  >
                    <GraduationCap size={16} />
                    {t("userSearchBar.increaseGrade")}
                  </DropdownMenuItem>

                  <DropdownMenuSeparator />

                  <DropdownMenuItem
                    onSelect={(e) => {
                      if (!confirmDelete) {
                        e.preventDefault(); // stay open so the user can actually see "Wirklich löschen"
                      }
                      onDeleteUsers();
                    }}
                    className={cn(
                      "gap-3",
                      confirmDelete
                        ? "font-semibold text-destructive focus:text-destructive"
                        : "text-muted-foreground",
                    )}
                    data-cy="user_action_delete"
                  >
                    <Trash2 size={16} />
                    {confirmDelete
                      ? t("userSearchBar.confirmDelete")
                      : t("userSearchBar.deleteUsers")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </CollapsibleContent>
        </Collapsible>

        {/* ── Settings panel ── */}
        <Collapsible open={showSettings} data-cy="user_search_settings_panel">
          <CollapsibleContent>
            <div className="rounded-xl border border-primary/10 bg-primary/5 p-4">
              {settingsContent}
            </div>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </TooltipProvider>
  );
}
