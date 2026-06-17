/**
 * Email templates for Composer notifications.
 */

export function approvalRequestTemplate(opts: {
  workflowName: string;
  runId: string;
  stepLabel: string;
  amount?: string;
  approveUrl: string;
}): { subject: string; html: string } {
  return {
    subject: `Approval required: ${opts.workflowName}`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #fafafa;">Approval Required</h2>
        <p style="color: #a1a1aa;">
          Workflow <strong>${opts.workflowName}</strong> needs your approval to continue.
        </p>
        <div style="background: #1a1a1d; border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; padding: 16px; margin: 16px 0;">
          <p style="color: #fafafa; margin: 0 0 8px 0;"><strong>Step:</strong> ${opts.stepLabel}</p>
          ${opts.amount ? `<p style="color: #fafafa; margin: 0 0 8px 0;"><strong>Amount:</strong> ${opts.amount}</p>` : ""}
          <p style="color: #a1a1aa; margin: 0;"><strong>Run:</strong> ${opts.runId.slice(0, 8)}</p>
        </div>
        <a href="${opts.approveUrl}" style="display: inline-block; background: #00cc6a; color: #09090b; padding: 10px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">
          Review &amp; Approve
        </a>
      </div>
    `,
  };
}

export function runFailedTemplate(opts: {
  workflowName: string;
  runId: string;
  error: string;
  dashboardUrl: string;
}): { subject: string; html: string } {
  return {
    subject: `Workflow failed: ${opts.workflowName}`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #fafafa;">Workflow Failed</h2>
        <p style="color: #a1a1aa;">
          Workflow <strong>${opts.workflowName}</strong> encountered an error.
        </p>
        <div style="background: #1a1a1d; border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; padding: 16px; margin: 16px 0;">
          <p style="color: #ef4444; margin: 0;"><strong>Error:</strong> ${opts.error}</p>
        </div>
        <a href="${opts.dashboardUrl}" style="display: inline-block; background: #1a1a1d; color: #fafafa; padding: 10px 24px; border-radius: 8px; text-decoration: none; font-weight: 600; border: 1px solid rgba(255,255,255,0.06);">
          View Run Details
        </a>
      </div>
    `,
  };
}

export function payoutSentTemplate(opts: {
  workflowName: string;
  amount: string;
  destination: string;
  transferType: string;
}): { subject: string; html: string } {
  return {
    subject: `Payout sent: ${opts.amount} to ${opts.destination}`,
    html: `
      <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #fafafa;">Payout Sent</h2>
        <p style="color: #a1a1aa;">
          Workflow <strong>${opts.workflowName}</strong> completed a payout.
        </p>
        <div style="background: #1a1a1d; border: 1px solid rgba(255,255,255,0.06); border-radius: 8px; padding: 16px; margin: 16px 0;">
          <p style="color: #00cc6a; margin: 0 0 8px 0;"><strong>Amount:</strong> ${opts.amount}</p>
          <p style="color: #fafafa; margin: 0 0 8px 0;"><strong>To:</strong> ${opts.destination}</p>
          <p style="color: #a1a1aa; margin: 0;"><strong>Via:</strong> ${opts.transferType}</p>
        </div>
      </div>
    `,
  };
}
