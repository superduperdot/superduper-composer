"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GitBranch, Loader2 } from "lucide-react";

export default function SetupPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    passphrase: "",
    passphraseConfirm: "",
    connectionName: "",
    clientId: "",
    clientSecret: "",
    environment: "testnet",
  });

  function update(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (form.passphrase !== form.passphraseConfirm) {
      setError("Passphrases do not match.");
      return;
    }
    if (form.passphrase.length < 8) {
      setError("Passphrase must be at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/config/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passphrase: form.passphrase,
          connectionName: form.connectionName,
          clientId: form.clientId,
          clientSecret: form.clientSecret,
          environment: form.environment,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Setup failed. Please try again.");
        return;
      }

      router.push("/overview");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[var(--radius-lg)] bg-accent">
          <GitBranch className="h-6 w-6 text-[#09090b]" />
        </div>
        <CardTitle className="text-xl">Set Up Composer</CardTitle>
        <CardDescription>
          Configure your passphrase and connect your first Brale account.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="passphrase">Passphrase</Label>
            <Input
              id="passphrase"
              type="password"
              value={form.passphrase}
              onChange={(e) => update("passphrase", e.target.value)}
              placeholder="Choose a secure passphrase"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="passphraseConfirm">Confirm Passphrase</Label>
            <Input
              id="passphraseConfirm"
              type="password"
              value={form.passphraseConfirm}
              onChange={(e) => update("passphraseConfirm", e.target.value)}
              placeholder="Confirm your passphrase"
              required
            />
          </div>

          <div className="h-px bg-border" />

          <div className="space-y-2">
            <Label htmlFor="connectionName">Connection Name</Label>
            <Input
              id="connectionName"
              value={form.connectionName}
              onChange={(e) => update("connectionName", e.target.value)}
              placeholder="My Brale Account"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="clientId">Brale Client ID</Label>
            <Input
              id="clientId"
              value={form.clientId}
              onChange={(e) => update("clientId", e.target.value)}
              placeholder="brale_client_..."
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="clientSecret">Brale Client Secret</Label>
            <Input
              id="clientSecret"
              type="password"
              value={form.clientSecret}
              onChange={(e) => update("clientSecret", e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Environment</Label>
            <Select value={form.environment} onValueChange={(v) => update("environment", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="testnet">Testnet</SelectItem>
                <SelectItem value="mainnet">Mainnet</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {error && (
            <p className="text-sm text-error" role="alert">{error}</p>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Complete Setup
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
