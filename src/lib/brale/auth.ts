const TOKEN_URL = "https://auth.brale.xyz/oauth2/token";
const BUFFER_SECONDS = 300;

export class BraleAuthManager {
  private token: string | null = null;
  private expiresAt: number = 0;
  private refreshPromise: Promise<string> | null = null;

  constructor(
    private clientId: string,
    private clientSecret: string,
  ) {}

  async getToken(): Promise<string> {
    if (this.token && !this.isExpiringSoon()) {
      return this.token;
    }

    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = this.fetchToken();
    try {
      return await this.refreshPromise;
    } finally {
      this.refreshPromise = null;
    }
  }

  private async fetchToken(): Promise<string> {
    const credentials = btoa(`${this.clientId}:${this.clientSecret}`);

    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Brale token request failed (${response.status}): ${text}`);
    }

    const data = (await response.json()) as {
      access_token: string;
      token_type: string;
      expires_in: number;
    };

    this.token = data.access_token;
    this.expiresAt = Date.now() + (data.expires_in - BUFFER_SECONDS) * 1000;

    return this.token;
  }

  private isExpiringSoon(): boolean {
    return Date.now() >= this.expiresAt;
  }

  invalidate(): void {
    this.token = null;
    this.expiresAt = 0;
  }
}
