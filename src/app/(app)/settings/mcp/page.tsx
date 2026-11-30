import Link from "next/link";
import { getMcpConnectorStatus, MCP_ROTATION_DAYS } from "@/lib/mcp/token-status";
import { McpRotatedForm } from "@/components/forms/mcp-rotated-form";

export const dynamic = "force-dynamic";

export default async function McpSettingsPage() {
  const status = await getMcpConnectorStatus();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/settings" className="ios-back">
          ‹ Settings
        </Link>
        <h1 className="mt-2 ios-large-title">MCP</h1>
        <p className="mt-1 text-[15px] text-[var(--muted)]">
          Read-only connector for Claude. The secret never appears here.
        </p>
      </div>

      {status.rotationDue && status.configured && (
        <section className="ios-group p-4">
          <p className="text-[15px] font-semibold text-[var(--warn)]">
            Rotation due
          </p>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Mark a rotation at least every {MCP_ROTATION_DAYS} days after you
            update <span className="font-medium">MCP_TOKEN</span> in Vercel
            Production and redeploy.
          </p>
        </section>
      )}

      {!status.configured && (
        <section className="ios-group p-4">
          <p className="text-[15px] font-semibold text-[var(--danger)]">
            Token not set
          </p>
          <p className="mt-1 text-[13px] text-[var(--muted)]">
            Claude cannot connect until MCP_TOKEN is set on this environment.
          </p>
        </section>
      )}

      <dl className="ios-group">
        <div className="ios-row">
          <dt className="text-[17px]">Status</dt>
          <dd className="text-[17px] text-[var(--muted)]">
            {status.configured ? "Configured" : "Not set"}
          </dd>
        </div>
        <div className="ios-row">
          <dt className="text-[17px]">Prefix</dt>
          <dd className="money text-[15px] text-[var(--muted)]">
            {status.tokenPrefix ?? "—"}
          </dd>
        </div>
        <div className="ios-row">
          <dt className="text-[17px]">Endpoint</dt>
          <dd className="max-w-[60%] break-all text-right text-[13px] text-[var(--muted)]">
            {status.endpoint}
          </dd>
        </div>
        <div className="ios-row">
          <dt className="text-[17px]">Last marked</dt>
          <dd className="text-[17px] text-[var(--muted)]">
            {status.rotatedAt ?? "Never"}
          </dd>
        </div>
      </dl>

      <section className="ios-group space-y-3 p-4">
        <p className="ios-headline">Connect Claude</p>
        <ol className="list-decimal space-y-2 pl-5 text-[15px] text-[var(--muted)]">
          <li>URL: the endpoint above. No query string.</li>
          <li>Authentication: none / no sign-in.</li>
          <li>
            Request header <span className="font-medium">authorization</span>{" "}
            = <span className="font-medium">Bearer mcp_live_…</span>
          </li>
        </ol>
        <p className="text-[13px] text-[var(--muted)]">
          Do not put the token in the URL, and do not screenshot it.
        </p>
      </section>

      <section className="ios-group space-y-3 p-4">
        <p className="ios-headline">Rotate</p>
        <ol className="list-decimal space-y-2 pl-5 text-[15px] text-[var(--muted)]">
          <li>Generate a new secret (PowerShell below, or openssl rand -hex 32 prefixed with mcp_live_).</li>
          <li>Vercel → Project → Environment Variables → Production → MCP_TOKEN.</li>
          <li>Redeploy Production.</li>
          <li>Update the header in claude.ai. Then stamp below.</li>
        </ol>
        <pre className="overflow-x-auto rounded-[var(--radius)] bg-[var(--surface-3)] p-3 text-[12px] leading-5">
{`$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
"mcp_live_" + [Convert]::ToHexString($bytes).ToLower()`}
        </pre>
        <McpRotatedForm />
      </section>
    </div>
  );
}
