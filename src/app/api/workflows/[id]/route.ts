import { NextRequest, NextResponse } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { workflows, workflowVersions } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "@/lib/auth/middleware";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;
    const db = getDb(env.DB);

    const [wf] = await db.select().from(workflows).where(eq(workflows.id, id)).limit(1);
    if (!wf) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    let steps: unknown[] = [];
    let uiSteps: unknown[] = [];
    if (wf.activeVersionId) {
      const [ver] = await db
        .select()
        .from(workflowVersions)
        .where(eq(workflowVersions.id, wf.activeVersionId))
        .limit(1);
      if (ver?.definitionJson) {
        try {
          const def = JSON.parse(ver.definitionJson);
          steps = def.steps ?? [];
          uiSteps = def.uiSteps ?? [];
        } catch { /* ignore parse errors */ }
      }
    }

    return NextResponse.json({
      id: wf.id,
      name: wf.name,
      description: wf.description,
      status: wf.status,
      steps,
      uiSteps,
      createdAt: wf.createdAt,
      updatedAt: wf.updatedAt,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;
    const db = getDb(env.DB);
    const body = await req.json();
    const now = new Date().toISOString();

    const updateFields: Record<string, unknown> = { updatedAt: now };
    if (body.name !== undefined) updateFields.name = body.name;
    if (body.status !== undefined) updateFields.status = body.status;
    if (body.description !== undefined) updateFields.description = body.description;

    await db.update(workflows).set(updateFields).where(eq(workflows.id, id));

    // Definition validation is deferred to activation — drafts may have
    // incomplete definitions (null trigger, UI-level step types, empty configs).

    if (body.definition || body.steps || body.uiSteps) {
      const definition = body.definition ?? {
        version: 1,
        trigger: null,
        steps: body.steps ?? [],
        guardrails: {},
      };
      if (body.uiSteps) {
        definition.uiSteps = body.uiSteps;
      }

      const [wf] = await db.select().from(workflows).where(eq(workflows.id, id)).limit(1);
      if (wf?.activeVersionId) {
        await db
          .update(workflowVersions)
          .set({ definitionJson: JSON.stringify(definition) })
          .where(eq(workflowVersions.id, wf.activeVersionId));
      }
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    const { env } = await getCloudflareContext({ async: true });
    const authError = await requireAuth(req, env.DB);
    if (authError) return authError;
    const db = getDb(env.DB);
    await db.delete(workflows).where(eq(workflows.id, id));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
