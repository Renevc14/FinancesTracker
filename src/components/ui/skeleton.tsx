import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} aria-hidden />;
}

function Row({ wide = false }: { wide?: boolean }) {
  return (
    <div className="ios-row">
      <div className="flex min-w-0 items-center gap-3">
        <Skeleton className="h-8 w-8 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-2.5 w-16" />
        </div>
      </div>
      <div className="space-y-2">
        <Skeleton className={cn("ml-auto h-3.5", wide ? "w-20" : "w-14")} />
        <Skeleton className="ml-auto h-2.5 w-10" />
      </div>
    </div>
  );
}

export function PageSkeleton({
  variant = "list",
}: {
  variant?: "home" | "list" | "settings" | "detail" | "form";
}) {
  if (variant === "home") {
    return (
      <div className="space-y-8" aria-busy="true" aria-label="Loading Home">
        <div className="space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-[176px] w-full rounded-[var(--radius-lg)]" />
        </div>
        <Skeleton className="h-28 w-full rounded-[var(--radius-lg)]" />
        <div className="ios-group">
          <div className="grid grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "space-y-2 p-4",
                  i % 2 === 1 && "border-l border-[var(--separator)]",
                  i > 1 && "border-t border-[var(--separator)]",
                )}
              >
                <Skeleton className="h-2.5 w-12" />
                <Skeleton className="h-5 w-20" />
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          <Skeleton className="h-6 w-16" />
          <div className="ios-group space-y-3 p-4">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-1.5 w-full rounded-full" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
        <div className="space-y-3">
          <Skeleton className="h-6 w-24" />
          <div className="ios-group">
            {Array.from({ length: 5 }).map((_, i) => (
              <Row key={i} wide />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (variant === "settings") {
    return (
      <div className="space-y-8" aria-busy="true" aria-label="Loading Settings">
        {["General", "Catalog", "Planning"].map((label) => (
          <section key={label} className="space-y-2">
            <p className="ios-section-label">{label}</p>
            <div className="ios-group">
              {Array.from({ length: label === "Catalog" ? 6 : 4 }).map(
                (_, i) => (
                  <div key={i} className="ios-row">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-4 w-10" />
                  </div>
                ),
              )}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (variant === "detail") {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading">
        <div className="space-y-2">
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-3.5 w-48" />
        </div>
        <div className="ios-group">
          <div className="grid grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "space-y-2 p-4",
                  i % 2 === 1 && "border-l border-[var(--separator)]",
                  i > 1 && "border-t border-[var(--separator)]",
                )}
              >
                <Skeleton className="h-2.5 w-14" />
                <Skeleton className="h-5 w-24" />
              </div>
            ))}
          </div>
        </div>
        <Skeleton className="h-9 w-full rounded-full" />
        <div className="ios-group p-4 space-y-3">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-24 w-full rounded-[var(--radius)]" />
        </div>
      </div>
    );
  }

  if (variant === "form") {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading form">
        <Skeleton className="h-8 w-32" />
        <div className="ios-group space-y-4 p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-12 w-full rounded-[var(--radius)]" />
            </div>
          ))}
        </div>
        <Skeleton className="h-12 w-full rounded-[var(--radius)]" />
      </div>
    );
  }

  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="flex items-end justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-3.5 w-36" />
        </div>
        <Skeleton className="h-8 w-16 rounded-full" />
      </div>
      <div className="ios-group">
        {Array.from({ length: 7 }).map((_, i) => (
          <Row key={i} />
        ))}
      </div>
    </div>
  );
}
