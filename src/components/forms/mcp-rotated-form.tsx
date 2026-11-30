"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { markMcpTokenRotatedAction } from "@/lib/actions";

export function McpRotatedForm() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          await markMcpTokenRotatedAction();
          router.refresh();
        });
      }}
    >
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "I rotated the token"}
      </Button>
    </form>
  );
}
