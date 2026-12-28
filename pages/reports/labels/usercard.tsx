/**
 * /reports/labels/usercard
 *
 * Choose what goes into the 3 × 5 boxes of the user ID card, see a preview
 * and create the PDF. The query selects the users and takes the same
 * parameters as /api/report/userlabels (none = all users).
 */

import { ArrowLeft, Printer } from "lucide-react";
import { useRouter } from "next/router";
import { useState } from "react";

import CardGrid from "@/components/labels/usercard/CardGrid";
import CardPreview from "@/components/labels/usercard/CardPreview";
import Layout from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/lib/i18n";
import {
  CARD_SIZES,
  CardContent as BoxContent,
  CardSize,
  DEFAULT_USER_CARD,
  mergeCells,
  UserCardLayout,
} from "@/lib/labels/userCard";

export default function UserCardEditorPage() {
  const router = useRouter();
  const [layout, setLayout] = useState<UserCardLayout>(DEFAULT_USER_CARD);
  const { invalid } = mergeCells(layout.cells);

  const change = (changes: Partial<UserCardLayout>) =>
    setLayout((prev) => ({ ...prev, ...changes }));

  const setCell = (row: number, column: number, content: BoxContent) =>
    change({
      cells: layout.cells.map((line, r) =>
        line.map((value, c) => (r === row && c === column ? content : value)),
      ),
    });

  const createPdf = () => {
    const params = new URLSearchParams(router.query as Record<string, string>);
    params.set("layout", JSON.stringify(layout));
    window.open(`/api/report/userlabels?${params}`, "_blank");
  };

  const usesText = layout.cells.some((line) => line.includes("text"));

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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {t("userCardEditor.content")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {t("userCardEditor.hint")}
              </p>

              <div className="flex gap-2">
                {(Object.keys(CARD_SIZES) as CardSize[]).map((size) => (
                  <Button
                    key={size}
                    variant={layout.size === size ? "default" : "outline"}
                    size="sm"
                    aria-pressed={layout.size === size}
                    onClick={() => change({ size })}
                    data-cy={`user-card-size-${size}`}
                  >
                    {t(`userCardEditor.sizes.${size}`)}
                  </Button>
                ))}
              </div>

              <CardGrid layout={layout} invalid={invalid} onChange={setCell} />

              {invalid.length > 0 && (
                <p
                  className="text-sm text-destructive"
                  data-cy="user-card-invalid"
                >
                  {t("userCardEditor.invalid", {
                    fields: invalid
                      .map((c) => t(`userCardEditor.contents.${c}`))
                      .join(", "),
                  })}
                </p>
              )}

              {usesText && (
                <div className="space-y-1.5">
                  <Label htmlFor="user-card-text">
                    {t("userCardEditor.freeText")}
                  </Label>
                  <Input
                    id="user-card-text"
                    value={layout.freeText}
                    maxLength={100}
                    onChange={(e) => change({ freeText: e.target.value })}
                    data-cy="user-card-text"
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                <Checkbox
                  id="user-card-header"
                  checked={layout.headerColor !== ""}
                  onCheckedChange={(checked) =>
                    change({
                      headerColor: checked ? DEFAULT_USER_CARD.headerColor : "",
                    })
                  }
                />
                <Label htmlFor="user-card-header">
                  {t("userCardEditor.headerColor")}
                </Label>
                {layout.headerColor !== "" && (
                  <Input
                    type="color"
                    className="w-14 h-8 p-1"
                    value={layout.headerColor}
                    onChange={(e) => change({ headerColor: e.target.value })}
                    aria-label={t("userCardEditor.headerColor")}
                    data-cy="user-card-header-color"
                  />
                )}
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="user-card-background"
                  checked={layout.background}
                  onCheckedChange={(checked) =>
                    change({ background: checked === true })
                  }
                  data-cy="user-card-background"
                />
                <Label htmlFor="user-card-background">
                  {t("userCardEditor.background")}
                </Label>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <Button
                  onClick={createPdf}
                  // Before the router is ready the selection is unknown
                  disabled={!router.isReady || invalid.length > 0}
                  data-cy="user-card-print"
                >
                  <Printer className="h-4 w-4 mr-2" />
                  {t("userCardEditor.createPdf")}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setLayout(DEFAULT_USER_CARD)}
                >
                  {t("userCardEditor.reset")}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {t("userCardEditor.preview")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {invalid.length === 0 && <CardPreview layout={layout} />}
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}
