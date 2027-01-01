import Link from "next/link";

/** The HealthConnect mark: a medical cross with a heartbeat, in blue-to-teal. */
export function LogoMark({ size = 36 }: { size?: number; tile?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/healthconnect-mark.svg" alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 object-contain" />;
}

/** HealthConnect logo: mark + wordmark. `dark` = white lettering for dark backgrounds. */
export function Logo({ dark = false, href = "/", tagline = true }: { dark?: boolean; href?: string; tagline?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5" aria-label="HealthConnect home">
      <LogoMark size={dark ? 34 : 38} />
      <span className="flex flex-col leading-none">
        <span className="text-[1.05rem] font-extrabold tracking-[0.02em] sm:text-[1.35rem]"><span className={dark ? "text-white" : "text-ink-950"}>HEALTH</span><span className={dark ? "text-gold-400" : "text-gold-600"}>CONNECT</span></span>
        {tagline && (
          <span className={`mt-1 text-[0.58rem] font-bold uppercase tracking-[0.24em] ${dark ? "text-gold-300" : "text-ink-700"}`}>
            A Nilaa AI initiative
          </span>
        )}
      </span>
    </Link>
  );
}
