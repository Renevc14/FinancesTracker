"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { deleteCashUseAction } from "@/lib/actions";

export function CashUseActions({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="text-[var(--danger)]"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await deleteCashUseAction(id);
          router.refresh();
        })
      }
    >
      Delete
    </Button>
  );
}
