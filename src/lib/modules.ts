import { Users, Briefcase, Store, Award, CalendarDays, FileSearch, type LucideIcon } from "lucide-react";

export type ModuleDef = {
  slug: string;
  name: string;
  short: string;
  icon: LucideIcon;
  description: string;
  features: string[];
  accent: string; // tailwind bg class for icon tile
};

export const MODULES: ModuleDef[] = [
  { slug: "network", name: "Healthcare Network", short: "Network", icon: Users, accent: "bg-sky-500",
    description: "Connect, follow, message and share clinical experience with healthcare professionals worldwide.",
    features: ["Connect & follow", "Direct messages", "Professional feed"] },
  { slug: "jobs", name: "Global Healthcare Jobs", short: "Jobs", icon: Briefcase, accent: "bg-indigo-500",
    description: "Doctor, nurse, allied health and hospital administration vacancies across the world.",
    features: ["Post vacancies", "One-click apply", "Live worldwide search"] },
  { slug: "vendors", name: "Healthcare Marketplace", short: "Marketplace", icon: Store, accent: "bg-emerald-500",
    description: "Medical equipment, consumables, pharma, diagnostics and hospital software with instant quotations.",
    features: ["Verified suppliers", "Request quotations", "List your products"] },
  { slug: "requirements", name: "Hospital Requirements & Tenders", short: "Tenders", icon: FileSearch, accent: "bg-teal-500",
    description: "Hospitals post what they need, suppliers quote — plus live hospital tenders from around the world.",
    features: ["Post requirements", "Vendor quotations", "Worldwide tenders"] },
  { slug: "training", name: "CME & Training", short: "CME", icon: Award, accent: "bg-orange-500",
    description: "Continuing medical education, certifications and skills courses for doctors, nurses and allied staff.",
    features: ["CME courses", "Certifications", "Enrol your team"] },
  { slug: "events", name: "Medical Conferences & Events", short: "Events", icon: CalendarDays, accent: "bg-blue-600",
    description: "Medical conferences, webinars and workshops for the healthcare community.",
    features: ["Upcoming events", "RSVP", "Host your own"] },
];

export const ROLES = [
  { value: "doctor", label: "Doctor / Dentist", hint: "Doctors, surgeons, specialists and dentists" },
  { value: "professional", label: "Healthcare Professional", hint: "Nurses, pharmacists, physios, allied health, technicians, biomedical engineers, administrators" },
  { value: "student", label: "Medical Student", hint: "Medical, dental, nursing, pharmacy and allied health students" },
  { value: "hospital", label: "Hospital / Institution", hint: "Hospitals, clinics, diagnostic centres and medical colleges" },
  { value: "vendor", label: "Healthcare Company", hint: "Equipment vendors, pharmaceutical companies and medical representatives" },
  { value: "services", label: "Services & Training", hint: "Consultants, recruitment agencies, training centres and event organisers" },
] as const;

/** The 20 member categories, each mapped to the base role that decides its dashboard and permissions. */
export const MEMBER_TYPES = [
  { value: "Doctors & surgeons", role: "doctor" },
  { value: "Dentists", role: "doctor" },
  { value: "Nurses", role: "professional" },
  { value: "Pharmacists", role: "professional" },
  { value: "Physiotherapists", role: "professional" },
  { value: "Allied healthcare professionals", role: "professional" },
  { value: "Medical technicians", role: "professional" },
  { value: "Biomedical engineers", role: "professional" },
  { value: "Hospital administrators", role: "professional" },
  { value: "Medical students", role: "student" },
  { value: "Hospitals & clinics", role: "hospital" },
  { value: "Diagnostic centres", role: "hospital" },
  { value: "Medical colleges", role: "hospital" },
  { value: "Medical equipment vendors", role: "vendor" },
  { value: "Pharmaceutical companies", role: "vendor" },
  { value: "Medical representatives", role: "vendor" },
  { value: "Healthcare consultants", role: "services" },
  { value: "Recruitment agencies", role: "services" },
  { value: "Training centres", role: "services" },
  { value: "Conference & event organisers", role: "services" },
] as const;
export const roleOfType = (t: string | null | undefined) => MEMBER_TYPES.find((m) => m.value === t)?.role ?? null;
export const typesOfRole = (r: string) => MEMBER_TYPES.filter((m) => m.role === r).map((m) => m.value);
export const ROLE_LABEL: Record<string, string> = Object.fromEntries(ROLES.map((r) => [r.value, r.label]));

/** Roles that can post jobs (employers and recruiters). */
export const EMPLOYER_ROLES = ["doctor", "hospital", "services"];
/** Roles that can publish courses and consulting services. */
export const PROVIDER_ROLES_TRAINING = ["doctor", "hospital", "services", "professional"];
export const SERVICE_CATEGORIES = [
  "Clinical consultation (professional)", "Hospital setup & planning", "Accreditation (NABH / JCI)", "Quality & patient safety",
  "Healthcare IT", "Medical coding & billing", "Recruitment & staffing", "Licensing exam coaching (e.g. NEET PG, USMLE, PLAB, DHA)",
  "Career counselling", "Regulatory & compliance", "Medical writing", "Other",
];

/** Roles that represent care providers (hire staff, post purchase requirements). */
export const PROVIDER_ROLES = ["doctor", "hospital"];

export const SPECIALTIES = [
  "General Medicine", "Family Medicine", "Internal Medicine", "General Surgery", "Cardiology", "Cardiothoracic Surgery",
  "Neurology", "Neurosurgery", "Orthopaedics", "Obstetrics & Gynaecology", "Paediatrics", "Neonatology", "Oncology",
  "Radiology", "Pathology", "Anaesthesiology", "Emergency Medicine", "Critical Care", "Dermatology", "Psychiatry",
  "Ophthalmology", "ENT", "Urology", "Nephrology", "Gastroenterology", "Pulmonology", "Endocrinology", "Dentistry",
  "Physiotherapy", "Nursing", "Pharmacy", "Laboratory Medicine", "Public Health", "Hospital Administration", "Multispecialty", "Other",
];
export const VENDOR_CATEGORIES = [
  "Medical Equipment", "Diagnostic & Imaging", "Surgical Instruments", "Medical Consumables", "Pharmaceuticals",
  "Laboratory Equipment", "Hospital Furniture", "Hospital IT / HMS", "Telemedicine", "Biomedical Services",
  "Hospital Linen & Uniforms", "Housekeeping & Sanitation", "Medical Gases", "Facility & Infrastructure", "Other",
];
