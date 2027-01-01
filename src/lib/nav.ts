import {
  Home, UserRound, SquarePen, Briefcase, FilePlus2, ClipboardList, Users, MessageSquare, Bell, Store, CalendarDays,
  GraduationCap, Building2, Package, Tag, Gift, ClipboardCheck, FileText, Megaphone, Globe, Search, Handshake,
  CreditCard, Wallet, Sparkles, BadgeCheck, type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; ai?: boolean; badge?: "notifications" };
export type RoleKind = "doctor" | "hospital" | "professional" | "student" | "vendor" | "services";

const c = {
  home: { href: "/dashboard", label: "Home", icon: Home },
  network: { href: "/dashboard/connections", label: "My Network", icon: Users, ai: true },
  messaging: { href: "/dashboard/network?tab=messages", label: "Messaging", icon: MessageSquare },
  notifications: { href: "/dashboard/notifications", label: "Notifications", icon: Bell, badge: "notifications" as const },
  post: { href: "/dashboard?compose=post", label: "Start a Post", icon: SquarePen },
  profile: { href: "/dashboard/profile", label: "Profile", icon: UserRound },
  orgProfile: { href: "/dashboard/profile", label: "Organisation Profile", icon: Building2 },
  search: { href: "/dashboard/search", label: "Search", icon: Search },
  verify: { href: "/dashboard/verification", label: "Get Verified", icon: BadgeCheck },
  matches: { href: "/dashboard/jobs/matches", label: "Jobs That Match You", icon: Briefcase, ai: true },
  jobs: { href: "/dashboard/jobs", label: "Jobs", icon: Briefcase },
  applied: { href: "/dashboard/jobs?tab=applied", label: "My Applications", icon: ClipboardList },
  postJob: { href: "/dashboard/jobs/post", label: "Post a Job", icon: FilePlus2 },
  posted: { href: "/dashboard/jobs?tab=posted", label: "Manage Job Posts", icon: ClipboardList },
  worldwide: { href: "/dashboard/jobs?tab=worldwide", label: "Worldwide Jobs", icon: Globe },
  cme: { href: "/dashboard/training", label: "Courses & CME", icon: GraduationCap },
  myCourses: { href: "/dashboard/training?tab=mine", label: "My Courses", icon: GraduationCap },
  services: { href: "/dashboard/services", label: "Consultants & Services", icon: Handshake },
  myServices: { href: "/dashboard/services?tab=mine", label: "My Services & Bookings", icon: Handshake },
  events: { href: "/dashboard/events", label: "Conferences & Events", icon: CalendarDays },
  marketplace: { href: "/dashboard/vendors", label: "Marketplace", icon: Store },
  requirements: { href: "/dashboard/requirements", label: "Purchase Requirements", icon: ClipboardCheck },
  nilaa: { href: "/dashboard/nilaa-ai", label: "Nilaa Healthcare AI", icon: Sparkles },
  billing: { href: "/dashboard/billing", label: "Plans & Billing", icon: CreditCard },
  earnings: { href: "/dashboard/earnings", label: "Earnings", icon: Wallet },
  promote: { href: "/dashboard/promote", label: "Promote & Ads", icon: Megaphone },
};

const main: Record<RoleKind, NavItem[]> = {
  doctor: [c.home, c.profile, c.post, c.matches, c.applied, c.cme, c.network, c.messaging, c.notifications, c.events],
  professional: [c.home, c.profile, c.post, c.matches, c.applied, c.cme, c.network, c.messaging, c.notifications, c.events],
  student: [c.home, c.profile, c.post, c.matches, c.applied, c.cme, c.network, c.messaging, c.notifications, c.events],
  hospital: [c.home, c.orgProfile, c.post, c.postJob, c.posted, c.requirements, c.marketplace, c.services, c.network, c.messaging, c.notifications, c.nilaa],
  vendor: [
    c.home,
    { href: "/dashboard/profile", label: "Company Profile", icon: Building2 },
    { href: "/dashboard/vendors?tab=mine", label: "Products & Enquiries", icon: Package },
    { href: "/dashboard/vendor/offers", label: "Offers", icon: Tag },
    { href: "/dashboard/vendor/free", label: "Free Items", icon: Gift },
    { href: "/dashboard/requirements", label: "Hospital Requirements", icon: ClipboardCheck, ai: true },
    { href: "/dashboard/requirements?tab=quotes", label: "Submit Quotation", icon: FileText },
    c.network, c.messaging, c.notifications,
    { href: "/dashboard/vendor/marketing", label: "Reach Hospitals", icon: Megaphone, ai: true },
  ],
  services: [c.home, c.orgProfile, c.post, c.myCourses, c.myServices, c.events, c.postJob, c.posted, c.network, c.messaging, c.notifications, c.earnings],
};

/** Everything else, shown under "More". */
const more: Record<RoleKind, NavItem[]> = {
  doctor: [c.search, c.worldwide, c.services, c.myServices, c.myCourses, c.postJob, c.posted, c.requirements, c.marketplace, c.verify, c.billing, c.earnings, c.promote],
  professional: [c.search, c.worldwide, c.services, c.myServices, c.myCourses, c.marketplace, c.verify, c.billing, c.earnings],
  student: [c.search, c.worldwide, c.services, c.verify, c.billing],
  hospital: [c.search, c.worldwide, c.cme, c.myCourses, c.events, c.verify, c.billing, c.earnings, c.promote],
  vendor: [c.search, c.events, c.marketplace, c.services, c.nilaa, c.verify, c.billing, c.promote],
  services: [c.search, c.cme, c.services, c.marketplace, c.worldwide, c.verify, c.billing, c.promote],
};

/** The LinkedIn-style top bar: a few primary destinations per role (everything else is in the grid menu). */
const top: Record<RoleKind, NavItem[]> = {
  doctor: [c.home, c.network, c.jobs, c.messaging, c.notifications, { ...c.cme, label: "CME" }],
  professional: [c.home, c.network, { ...c.matches, label: "Jobs" }, c.messaging, c.notifications, { ...c.cme, label: "CME" }],
  student: [c.home, c.network, { ...c.matches, label: "Jobs" }, c.messaging, c.notifications, { ...c.cme, label: "Courses" }],
  hospital: [c.home, c.network, { ...c.posted, label: "Hiring" }, c.messaging, c.notifications, { ...c.requirements, label: "Requirements" }],
  vendor: [
    c.home, c.network,
    { href: "/dashboard/requirements", label: "Requirements", icon: ClipboardCheck, ai: true },
    c.messaging, c.notifications,
    { href: "/dashboard/vendors?tab=mine", label: "Products", icon: Package },
    { href: "/dashboard/vendor/marketing", label: "Reach Hospitals", icon: Megaphone, ai: true },
  ],
  services: [c.home, c.network, { ...c.myCourses, label: "Courses" }, c.messaging, c.notifications, { ...c.myServices, label: "Bookings" }],
};

export function roleKind(role: string | null | undefined): RoleKind {
  return role === "hospital" || role === "professional" || role === "vendor" || role === "student" || role === "services" ? role : "doctor";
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
