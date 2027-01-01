import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isGoogleEnabled, isPasswordEnabled } from "@/lib/auth";
import { AuthShell } from "@/components/AuthShell";
import { GoogleAuthCard } from "@/components/GoogleAuthCard";
import SignUpForm from "./SignUpForm";

export const metadata = { title: "Create your account – HealthConnect" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ error?: string; ref?: string }> }) {
  const { error, ref } = await searchParams;
  if (await getSession()) redirect("/dashboard");
  if (isPasswordEnabled) return <SignUpForm googleEnabled={isGoogleEnabled} referral={(ref ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 20)} />;
  return (
    <AuthShell>
      <GoogleAuthCard mode="sign-up" googleEnabled={isGoogleEnabled} error={error ? error.slice(0, 40) : null} />
    </AuthShell>
  );
}
