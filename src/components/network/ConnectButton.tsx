import Link from "next/link";
import { Check, Clock, MessageSquare, UserPlus } from "lucide-react";
import { SubmitButton } from "@/components/SubmitButton";
import { requestConnection, respondConnection, removeConnection } from "@/app/dashboard/network-actions";
import type { Relation } from "@/lib/network";

/** Connect / Pending / Accept / Connected (+ Message) for one member. */
export function ConnectButton({ userId, rel, size = "sm", showMessage = false }: { userId: string; rel: Relation; size?: "sm" | "md"; showMessage?: boolean }) {
  const sm = size === "sm" ? " btn-sm" : "";
  if (rel.blockedByMe || rel.blockedMe) return null;
  if (rel.connected) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        <span className={`btn-ghost${sm} cursor-default`}><Check size={13} /> Connected</span>
        {showMessage && <Link href={`/dashboard/network?tab=messages&with=${userId}`} className={`btn-primary${sm}`}><MessageSquare size={13} /> Message</Link>}
      </span>
    );
  }
  if (rel.pendingIn) {
    return (
      <span className="inline-flex gap-2">
        <form action={respondConnection}><input type="hidden" name="userId" value={userId} /><input type="hidden" name="decision" value="accept" /><SubmitButton className={`btn-primary${sm}`}>Accept</SubmitButton></form>
        <form action={respondConnection}><input type="hidden" name="userId" value={userId} /><input type="hidden" name="decision" value="decline" /><SubmitButton className={`btn-ghost${sm}`}>Ignore</SubmitButton></form>
      </span>
    );
  }
  if (rel.pendingOut) {
    return (
      <form action={removeConnection}><input type="hidden" name="userId" value={userId} />
        <SubmitButton className={`btn-ghost${sm}`}><Clock size={13} /> Pending · Withdraw</SubmitButton>
      </form>
    );
  }
  return (
    <form action={requestConnection}><input type="hidden" name="userId" value={userId} />
      <SubmitButton className={`btn-primary${sm}`}><UserPlus size={13} /> Connect</SubmitButton>
    </form>
  );
}
