import {
  Home, UserRound, SquarePen, Briefcase, FilePlus2, ClipboardList, Users, MessageSquare, Bell, Store, CalendarDays,
  GraduationCap, Building2, Package, Tag, Gift, ClipboardCheck, FileText, Megaphone, Globe, type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; ai?: boolean; badge?: "notifications" };
export type RoleKind = "doctor" | "hospital" | "professional" | "vendor";

const common = {
  home: { href: "/dashboard", label: "Home", icon: Home },
  connections: { href: "/dashboard/connections", label: "Connections", icon: Users, ai: true },
  messaging: { href: "/dashboard/network?tab=messages", label: "Messaging", icon: MessageSquare },
  notifications: { href: "/dashboard/notifications", label: "Notifications", icon: Bell, badge: "notifications" as const },
  post: { href: "/dashboard?compose=post", label: "Start a Post", icon: SquarePen },
  profile: { href: "/dashboard/profile", label: "Profile", icon: UserRound },
  matches: { href: "/dashboard/jobs/matches", label: "Jobs That Match You", icon: Briefcase, ai: true },
  applied: { href: "/dashboard/jobs?tab=applied", label: "My Applications", icon: ClipboardList },
  postJob: { href: "/dashboard/jobs/post", label: "Post a Job", icon: FilePlus2 },
  posted: { href: "/dashboard/jobs?tab=posted", label: "Manage Job Posts", icon: ClipboardList },
  cme: { href: "/dashboard/training", label: "CME & Training", icon: GraduationCap },
  events: { href: "/dashboard/events", label: "Conferences & Events", icon: CalendarDays },
  marketplace: { href: "/dashboard/vendors", label: "Marketplace", icon: Store },
  requirements: { href: "/dashboard/requirements", label: "Purchase Requirements", icon: ClipboardCheck },
  worldwide: { href: "/dashboard/jobs?tab=worldwide", label: "Worldwide Jobs", icon: Globe },
};

const main: Record<RoleKind, NavItem[]> = {
  doctor: [
    common.home, common.profile, common.post, common.matches, common.applied, common.cme,
    common.connections, common.messaging, common.notifications, common.events,
  ],
  hospital: [
    { ...common.home }, { ...common.profile, label: "Organisation Profile", icon: Building2 }, common.post,
    common.postJob, common.posted, common.requirements, common.marketplace,
    common.connections, common.messaging, common.notifications,
  ],
  professional: [
    common.home, common.profile, common.post, common.matches, common.applied, common.cme,
    common.connections, common.messaging, common.notifications,
  ],
  vendor: [
    common.home,
    { href: "/dashboard/profile", label: "Company Profile", icon: Building2 },
    { href: "/dashboard/vendors?tab=mine", label: "Products & Services", icon: Package },
    { href: "/dashboard/vendor/offers", label: "Offers", icon: Tag },
    { href: "/dashboard/vendor/free", label: "Free Items", icon: Gift },
    { href: "/dashboard/requirements", label: "Hospital Requirements", icon: ClipboardCheck, ai: true },
    { href: "/dashboard/requirements?tab=quotes", label: "Submit Quotation", icon: FileText },
    common.connections, common.messaging, common.notifications,
    { href: "/dashboard/vendor/marketing", label: "Reach Hospitals", icon: Megaphone, ai: true },
  ],
};

/** Everything else, shown under "More". */
const more: Record<RoleKind, NavItem[]> = {
  doctor: [common.worldwide, common.postJob, common.posted, common.requirements, common.marketplace],
  hospital: [common.worldwide, common.events, common.cme],
  professional: [common.worldwide, common.events],
  vendor: [common.events, common.marketplace],
};

/** The LinkedIn-style top bar: a few primary destinations per role (everything else is in the grid menu). */
const top: Record<RoleKind, NavItem[]> = {
  doctor: [
    common.home,
    { href: "/dashboard/connections", label: "My Network", icon: Users, ai: true },
    { href: "/dashboard/jobs", label: "Jobs", icon: Briefcase },
    common.messaging, common.notifications,
    { href: "/dashboard/training", label: "CME", icon: GraduationCap },
  ],
  hospital: [
    common.home,
    { href: "/dashboard/connections", label: "My Network", icon: Users, ai: true },
    { href: "/dashboard/jobs?tab=posted", label: "Hiring", icon: Briefcase },
    common.messaging, common.notifications,
    { href: "/dashboard/requirements", label: "Requirements", icon: ClipboardCheck },
  ],
  professional: [
    common.home,
    { href: "/dashboard/connections", label: "My Network", icon: Users, ai: true },
    { href: "/dashboard/jobs/matches", label: "Jobs", icon: Briefcase, ai: true },
    common.messaging, common.notifications,
    { href: "/dashboard/training", label: "CME", icon: GraduationCap },
  ],
  vendor: [
    common.home,
    { href: "/dashboard/connections", label: "My Network", icon: Users, ai: true },
    { href: "/dashboard/requirements", label: "Requirements", icon: ClipboardCheck, ai: true },
    common.messaging, common.notifications,
    { href: "/dashboard/vendors?tab=mine", label: "Products & Services", icon: Package },
    { href: "/dashboard/vendor/marketing", label: "Reach Hospitals", icon: Megaphone, ai: true },
  ],
};

export function roleKind(role: string | null | undefined): RoleKind {
  return role === "hospital" || role === "professional" || role === "vendor" ? role : "doctor";
}

export function topNavFor(role: string | null | undefined) {
  const { main: m, more: mo, kind } = navFor(role);
  const primary = top[kind];
  const taken = new Set(primary.map((i) => i.href));
  // Grid menu: every other destination of this role, without duplicates.
  const rest = [...m, ...mo].filter((i, idx, all) => !taken.has(i.href) && i.href !== "/dashboard/profile" && all.findIndex((x) => x.href === i.href) === idx);
  return { primary, rest, kind, all: [...m, ...mo] };
}

export function navFor(role: string | null | undefined) {
  const r = roleKind(role);
  return { main: main[r], more: more[r], kind: r };
}
