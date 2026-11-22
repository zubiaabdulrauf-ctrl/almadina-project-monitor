import { cn } from "@/lib/utils";

export function Wordmark({
  inverted = false,
  showSubtitle = false,
  className,
}: {
  inverted?: boolean;
  showSubtitle?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col", className)}>
      <div className="flex items-center gap-2.5">
        <span className={cn("text-lg font-bold tracking-tight", inverted ? "text-sidebar-foreground" : "text-primary")}>
          المدينة
        </span>
        <span className="h-4 w-0.5 bg-gold" aria-hidden="true" />
        <span
          dir="ltr"
          className={cn(
            "text-sm font-semibold tracking-wide",
            inverted ? "text-sidebar-foreground/85" : "text-foreground/80",
          )}
        >
          Almadina
        </span>
      </div>
      {showSubtitle && (
        <span className={cn("mt-0.5 text-[11px]", inverted ? "text-sidebar-foreground/65" : "text-muted-foreground")}>
          شركة مصراتة للدهانات — متابعة المشاريع
        </span>
      )}
    </div>
  );
}