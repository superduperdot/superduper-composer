"use client";

import { useState } from "react";
import { Header } from "@/components/layout/header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Send } from "lucide-react";

export default function NotificationsPage() {
  const [apiKey, setApiKey] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [fromName, setFromName] = useState("");
  const [replyTo, setReplyTo] = useState("");

  return (
    <>
      <Header title="Notifications" />
      <div className="p-6 space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-text-1">Notification Settings</h2>
          <p className="text-sm text-text-2 mt-1">Configure email notifications via Resend.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Resend Configuration</CardTitle>
            <CardDescription>
              Enter your Resend API key to enable email notifications from workflows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>API Key</Label>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="re_••••••••"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>From Email</Label>
                <Input
                  type="email"
                  value={fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)}
                  placeholder="noreply@example.com"
                />
              </div>
              <div className="space-y-2">
                <Label>From Name</Label>
                <Input
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  placeholder="Composer"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Reply-To</Label>
              <Input
                type="email"
                value={replyTo}
                onChange={(e) => setReplyTo(e.target.value)}
                placeholder="support@example.com"
              />
            </div>
            <div className="flex items-center gap-3 pt-2">
              <Button>Save Settings</Button>
              <Button variant="outline">
                <Send className="h-4 w-4" />
                Send Test Email
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
