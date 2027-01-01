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
  { value: "doctor", label: "Doctor / Specialist", hint: "Doctors, consultants, surgeons, dentists and medical leaders" },
  { value: "hospital", label: "Hospital / Clinic", hint: "Register your hospital, clinic, lab or healthcare group" },
  { value: "professional", label: "Nurse / Allied Health", hint: "Nurses, pharmacists, technicians, therapists and support staff" },
  { value: "vendor", label: "Healthcare Vendor", hint: "Medical equipment, pharma, lab and hospital IT suppliers" },
] as const;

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
