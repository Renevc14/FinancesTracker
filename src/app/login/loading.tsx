import { Skeleton } from "@/components/ui/skeleton";
import { APP_NAME } from "@/lib/brand";

export default function LoginLoading() {
  return (
    <div className="relative flex min-h-dvh items-center justify-center px-6">
      <div className="w-full max-w-sm space-y-8">
        <p className="ios-large-title text-center text-[var(--ink)]">
          {APP_NAME}
        </p>
        <div className="ios-group space-y-4 p-5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-12 w-full rounded-[var(--radius)]" />
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-12 w-full rounded-[var(--radius)]" />
          <Skeleton className="h-14 w-full rounded-[var(--radius-lg)]" />
        </div>
      </div>
    </div>
  );
}
