import Link from "next/link";
import { Logo } from "@/components/Logo";

export const metadata = { title: "Account suspended – HealthConnect" };

export default function Suspended() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-5">
      <div className="card max-w-md p-8 text-center">
        <div className="flex justify-center"><Logo /></div>
        <h1 className="mt-6 text-xl font-bold">Your account is suspended</h1>
        <p className="mt-2 text-sm text-ink-900/65">
          An administrator has suspended this account, usually after reports of content or activity that breaks the{" "}
          <Link href="/terms" className="underline">terms</Link>.{contact ? <> To appeal, write to <a className="underline" href={`mailto:${contact}`}>{contact}</a>.</> : null}
        </p>
      </div>
    </main>
  );
}
