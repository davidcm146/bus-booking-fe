"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, LogIn, ShieldCheck, Globe } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLocale } from "@/contexts/LocaleContext";
import { DEMO_OPERATOR_PHONE, DEMO_OPERATOR_PASSWORD } from "@/lib/auth/authService";

interface LoginFormProps {
  readonly redirectUrl?: string;
}

export function LoginForm({ redirectUrl }: LoginFormProps) {
  const router = useRouter();
  const { logIn, loginWithGoogle } = useAuth();
  const { t } = useLocale();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await logIn({ phone, password });
      router.push(redirectUrl || "/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md border-0 bg-surface p-2 shadow-float ring-1 ring-border/70">
      <CardHeader className="pb-2">
        <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-primary-light text-primary">
          <LogIn className="h-5 w-5" />
        </span>
        <CardTitle className="text-3xl font-extrabold tracking-[-0.04em]">{t("auth.welcomeBack")}</CardTitle>
        <p className="text-sm leading-6 text-muted-foreground">{t("auth.signInSubtitle")}</p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="phone">{t("auth.phone")}</Label>
            <Input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+84 90 123 4567"
              required
            />
          </div>
          <div className="rounded-xl border border-primary/20 bg-primary-light/25 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold">{t("auth.demoOperator")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{DEMO_OPERATOR_PHONE} · {DEMO_OPERATOR_PASSWORD}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => { setPhone(DEMO_OPERATOR_PHONE); setPassword(DEMO_OPERATOR_PASSWORD); }}>
                {t("auth.useDemo")}
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t("auth.password")}</Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>
          {error && <p className="rounded-xl bg-destructive/10 p-3 text-sm font-medium text-destructive" role="alert">{error}</p>}
          <Button type="submit" size="lg" className="w-full" disabled={loading}>
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t("auth.signInSecurely")}
          </Button>
          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
            <div className="relative flex justify-center text-xs"><span className="bg-surface px-2 text-muted-foreground">{t("auth.or")}</span></div>
          </div>
          <Button type="button" variant="outline" size="lg" className="w-full" onClick={loginWithGoogle}>
            <Globe className="mr-2 h-5 w-5" />
            {t("auth.continueWithGoogle")}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {t("auth.noAccount")}{" "}
            <Link href="/signup" className="font-medium text-primary hover:underline">
              {t("auth.signUp")}
            </Link>
          </p>
          <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-success" />
            BusGo Security
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
