import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookType } from "@/entities/BookType";
import { translations } from "@/entities/fieldTranslations";
import { toCalendarDay } from "@/lib/utils/dateutils";
import { Dispatch } from "react";

type BookDateFieldProps = {
  fieldType: string;
  editable: boolean;
  setBookData: Dispatch<BookType>;
  book: BookType;
};

const BookDateField = ({
  fieldType,
  editable,
  setBookData,
  book,
}: BookDateFieldProps) => {
  const label = (translations["books"] as any)[fieldType] ?? fieldType;
  const rawValue = (book as any)[fieldType];
  const inputValue = toCalendarDay(rawValue);

  return (
    <div
      className="flex flex-col gap-1.5"
      data-cy={`book_${fieldType}_datepicker`}
    >
      <Label
        htmlFor={`date-${fieldType}`}
        className="text-xs text-muted-foreground"
      >
        {label}
      </Label>
      <Input
        id={`date-${fieldType}`}
        type="date"
        value={inputValue}
        disabled={!editable}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) return;
          setBookData({
            ...book,
            // keep the plain string: parsing a half-typed year breaks it
            [fieldType]: val,
          });
        }}
      />
    </div>
  );
};

export default BookDateField;
