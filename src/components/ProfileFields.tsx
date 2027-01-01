"use client";
import { SPECIALTIES, MODULES, VENDOR_CATEGORIES, typesOfRole } from "@/lib/modules";

export type Profile = {
  role: string;
  memberType: string;
  designation: string;
  organization: string;
  specialty: string;
  facilityType: string;
  experienceYears: string;
  bedCount: string;
  vendorCategory: string;
  website: string;
  bio: string;
  interests: string[];
};

export const emptyProfile = (role = "doctor"): Profile => ({
  role, memberType: typesOfRole(role).length === 1 ? typesOfRole(role)[0] : "", designation: "", organization: "", specialty: "", facilityType: "", experienceYears: "",
  bedCount: "", vendorCategory: "", website: "", bio: "", interests: [],
});

const DESIGNATIONS: Record<string, string[]> = {
  doctor: ["Consultant", "Senior Consultant", "Specialist", "Resident / Registrar", "Medical Officer", "General Practitioner",
    "Surgeon", "Head of Department", "Medical Director", "Dentist", "Intern"],
  hospital: ["Chairperson / Owner", "CEO / Managing Director", "Medical Superintendent", "Hospital Administrator",
    "HR / Recruitment", "Procurement / Purchase Head", "Operations Manager"],
  professional: ["Staff Nurse", "Nurse Practitioner", "Nursing Supervisor", "Nursing Superintendent", "Pharmacist",
    "Lab Technician", "Radiographer", "Physiotherapist", "Dietitian", "OT Technician", "Paramedic", "Medical Coder", "Other allied health"],
  vendor: ["Founder / CEO", "Sales Head", "Business Development", "Key Account Manager", "Medical Representative", "Product Specialist", "Partnerships Manager"],
  student: ["MBBS student", "BDS student", "Intern (CRMI)", "Nursing student", "Pharmacy student", "Physiotherapy student", "Allied health student", "Postgraduate aspirant"],
  services: ["Founder / Director", "Principal Consultant", "Consultant", "Recruitment Manager", "Training Head", "Faculty / Trainer", "Event Manager"],
};
const FACILITY_TYPES = ["Multispecialty hospital", "Super-specialty hospital", "Clinic / polyclinic", "Nursing home",
  "Diagnostic centre / lab", "Dental clinic", "Pharmacy", "Medical college", "Hospital group / chain", "Government hospital"];

/** Converts the form state to the payload Better Auth expects. */
export function toUserFields(p: Profile) {
  return {
    role: p.role,
    memberType: p.memberType || undefined,
    designation: p.designation || undefined,
    organization: p.organization || undefined,
    specialty: p.specialty || undefined,
    facilityType: p.facilityType || undefined,
    experienceYears: p.experienceYears ? Number(p.experienceYears) : undefined,
    bedCount: p.bedCount ? Number(p.bedCount) : undefined,
    vendorCategory: p.vendorCategory || undefined,
    website: p.website || undefined,
    bio: p.bio || undefined,
    interests: p.interests.join(", ") || undefined,
  };
}

export function validateProfile(p: Profile): string | null {
  if (!p.memberType) return "Choose your category.";
  if (!p.organization.trim()) return p.role === "vendor" ? "Enter your company name." : p.role === "hospital" ? "Enter your institution's name." : p.role === "student" ? "Enter your college or university." : p.role === "services" ? "Enter your organisation's name." : "Enter your hospital, clinic or workplace.";
  if (!p.designation) return "Choose your designation.";
  if (p.role === "vendor" && !p.vendorCategory) return "Choose your product category.";
  if (p.role === "doctor" && !p.specialty) return "Choose your specialty.";
  return null;
}

export function ProfileFields({ value, onChange, hideBio = false }: { value: Profile; onChange: (p: Profile) => void; hideBio?: boolean }) {
  const set = (k: keyof Profile, v: string | string[]) => onChange({ ...value, [k]: v });
  const isVendor = value.role === "vendor";
  const isOrg = value.role === "hospital" || value.role === "services";
  const types = typesOfRole(value.role);
  const toggleInterest = (slug: string) =>
    set("interests", value.interests.includes(slug) ? value.interests.filter((s) => s !== slug) : [...value.interests, slug]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label className="label">Category *</label>
        <div className="flex flex-wrap gap-2">
          {types.map((t) => (
            <button type="button" key={t} onClick={() => set("memberType", t)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${value.memberType === t ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-900/75 ring-ink-900/15 hover:ring-ink-900/30"}`}>
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="sm:col-span-2">
        <label className="label">{isVendor ? "Company name" : value.role === "hospital" ? "Institution name" : value.role === "services" ? "Organisation name" : value.role === "student" ? "College / university" : "Current hospital / workplace"} *</label>
        <input className="input" value={value.organization} onChange={(e) => set("organization", e.target.value)}
          placeholder={isVendor ? "e.g. MedEquip Solutions" : "e.g. City Care Multispecialty Hospital"} />
      </div>
      <div>
        <label className="label">Designation *</label>
        <select className="input" value={value.designation} onChange={(e) => set("designation", e.target.value)}>
          <option value="">Select…</option>
          {(DESIGNATIONS[value.role] ?? DESIGNATIONS.doctor).map((d) => <option key={d}>{d}</option>)}
        </select>
      </div>

      {isVendor ? (
        <div>
          <label className="label">Product / service category *</label>
          <select className="input" value={value.vendorCategory} onChange={(e) => set("vendorCategory", e.target.value)}>
            <option value="">Select…</option>
            {VENDOR_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      ) : (
        <div>
          <label className="label">{isOrg ? "Main specialty" : "Specialty / department"} {value.role === "doctor" && "*"}</label>
          <select className="input" value={value.specialty} onChange={(e) => set("specialty", e.target.value)}>
            <option value="">Select…</option>
            {SPECIALTIES.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
      )}

      {value.role === "hospital" && (
        <>
          <div>
            <label className="label">Facility type</label>
            <select className="input" value={value.facilityType} onChange={(e) => set("facilityType", e.target.value)}>
              <option value="">Select…</option>
              {FACILITY_TYPES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Number of beds</label>
            <input className="input" type="number" min={0} value={value.bedCount} onChange={(e) => set("bedCount", e.target.value)} placeholder="e.g. 250" />
          </div>
        </>
      )}

      {!isVendor && !isOrg && value.role !== "student" && (
        <div>
          <label className="label">Years of experience</label>
          <input className="input" type="number" min={0} max={60} value={value.experienceYears} onChange={(e) => set("experienceYears", e.target.value)} placeholder="e.g. 12" />
        </div>
      )}

      {(isVendor || isOrg) && (
        <div>
          <label className="label">Website</label>
          <input className="input" type="url" value={value.website} onChange={(e) => set("website", e.target.value)} placeholder="https://" />
        </div>
      )}

      {!hideBio && <div className="sm:col-span-2">
        <label className="label">{isVendor ? "What do you offer hospitals and clinics?" : "Short bio"}</label>
        <textarea className="input min-h-24" value={value.bio} onChange={(e) => set("bio", e.target.value)} maxLength={600}
          placeholder={isVendor ? "Products, services, regions you serve…" : "Your experience, achievements and what you're looking for…"} />
      </div>}

      <div className="sm:col-span-2">
        <label className="label">I&apos;m interested in</label>
        <div className="flex flex-wrap gap-2">
          {MODULES.filter((m) => value.role !== "vendor" || m.slug !== "training").map((m) => {
            const on = value.interests.includes(m.slug);
            return (
              <button type="button" key={m.slug} onClick={() => toggleInterest(m.slug)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${on ? "bg-ink-900 text-white ring-ink-900" : "bg-white text-ink-900/75 ring-ink-900/15 hover:ring-ink-900/30"}`}>
                <m.icon size={13} /> {m.short}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
