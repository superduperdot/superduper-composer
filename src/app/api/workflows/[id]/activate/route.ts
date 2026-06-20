import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { workflows, workflowVersions, connections, wallets } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { createClientForConnection } from "@/lib/brale/client";
import { encrypt } from "@/lib/auth/crypto";
import { writeAuditLog } from "@/lib/db/queries";
import { requireAuth } from "@/lib/auth/middleware";
import { workflowDefinitionSchema } from "@/lib/workflow/schema";

/**
 * POST /api/workflows/[id]/activate
 *
 * Activates a workflow:
 * 1. Validates the definition has a trigger
 * 2. If trigger requires webhooks (wallet_received / deposit), subscribes to Brale webhooks
 * 3. Sets workflow status to "active"
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { env } = await getCloudflareContext({ async: true });
  const authError = await requireAuth(req, env.DB);
  if (authError) return authError;
  const db = getDb(env.DB);

  const [wf] = await db.select().from(workflows).where(eq(workflows.id, id)).limit(1);
  if (!wf) return NextResponse.json({ error: "Workflow not found" }, { status: 404 });

  // Optionally accept updated definition in the body
  const body = await req.json().catch(() => ({}));

  // Save definition if provided
  if (body.definition && wf.activeVersionId) {
    await db
      .update(workflowVersions)
      .set({ definitionJson: JSON.stringify(body.definition) })
      .where(eq(workflowVersions.id, wf.activeVersionId));
  }
  if (body.name) {
    await db.update(workflows).set({ name: body.name }).where(eq(workflows.id, id));
  }

  // Parse and validate the definition
  let trigger: Record<string, unknown> | null = null;
  if (wf.activeVersionId) {
    const [ver] = await db
      .select()
      .from(workflowVersions)
      .where(eq(workflowVersions.id, wf.activeVersionId))
      .limit(1);
    if (ver?.definitionJson) {
      try {
        const def = JSON.parse(ver.definitionJson);

        const validationResult = workflowDefinitionSchema.safeParse(def);
        if (!validationResult.success) {
          return NextResponse.json(
            { error: "Invalid workflow definition", issues: validationResult.error.issues },
            { status: 400 },
          );
        }
        // Find the WHEN step's config
        const whenStep = (def.steps ?? []).find(
          (s: { type?: string }) => s.type === "when" || s.type === "WHEN",
        );
        trigger = whenStep?.config ?? def.trigger ?? null;
      } catch { /* ignore */ }
    }
  }

  if (!trigger?.triggerType) {
    return NextResponse.json(
      { error: "Workflow must have a trigger configured before activation" },
      { status: 400 },
    );
  }

  const triggerType = trigger.triggerType as string;

  // For wallet_received and deposit triggers, register Brale webhooks
  if (triggerType === "wallet_received" || triggerType === "deposit") {
    const connectionId = trigger.connectionId as string;
    if (!connectionId) {
      return NextResponse.json(
        { error: "Trigger must have a connection selected" },
        { status: 400 },
      );
    }

    // Resolve the wallet to confirm it exists
    if (triggerType === "wallet_received" && trigger.walletId) {
      const [wallet] = await db
        .select()
        .from(wallets)
        .where(eq(wallets.id, trigger.walletId as string))
        .limit(1);
      if (!wallet) {
        return NextResponse.json({ error: "Selected wallet not found" }, { status: 400 });
      }
    }

    try {
      const { client, braleAccountId } = await createClientForConnection(
        db,
        connectionId,
        env.ENCRYPTION_KEY,
      );

      // Build the webhook URL - uses the Brale accountId as the path segment
      const baseUrl = req.headers.get("x-forwarded-host")
        ? `https://${req.headers.get("x-forwarded-host")}`
        : new URL(req.url).origin;
      const webhookUrl = `${baseUrl}/api/webhooks/brale/${braleAccountId}`;

      // Check if a webhook subscription already exists for this URL
      const existingSubs = await client.listWebhookSubscriptions(braleAccountId);
      const alreadySubscribed = existingSubs.some(
        (sub) => sub.url === webhookUrl && sub.status === "active",
      );

      if (!alreadySubscribed) {
        // Subscribe to transfer.completed and payment.completed events
        const events =
          triggerType === "wallet_received"
            ? ["transfer.completed"]
            : ["payment.completed"];

        const subscription = await client.createWebhookSubscription(
          braleAccountId,
          webhookUrl,
          events,
        );

        // Store the webhook signing secret (encrypted) on the connection
        if (subscription.sharedSecret) {
          const [conn] = await db
            .select()
            .from(connections)
            .where(eq(connections.id, connectionId))
            .limit(1);

          if (conn && !conn.webhookSecretEnc) {
            const encSecret = await encrypt(subscription.sharedSecret, env.ENCRYPTION_KEY);
            await db
              .update(connections)
              .set({ webhookSecretEnc: encSecret })
              .where(eq(connections.id, connectionId));
          }
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unknown error";
      return NextResponse.json(
        { error: `Failed to register webhook: ${message}` },
        { status: 500 },
      );
    }
  }

  // Set workflow to active
  const now = new Date().toISOString();
  await db
    .update(workflows)
    .set({ status: "active", updatedAt: now })
    .where(eq(workflows.id, id));

  await writeAuditLog(db, "workflow.activated", {
    resourceType: "workflow",
    resourceId: id,
    detail: `Activated workflow "${wf.name}" with trigger: ${triggerType}`,
  });

  return NextResponse.json({
    ok: true,
    status: "active",
    triggerType,
    message:
      triggerType === "wallet_received"
        ? "Webhook subscription registered. Workflow will trigger when funds are received."
        : triggerType === "deposit"
          ? "Webhook subscription registered. Workflow will trigger on deposit received."
          : "Workflow activated.",
  });
}
