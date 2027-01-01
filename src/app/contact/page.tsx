import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Contact us – HealthConnect" };

export default function ContactPage() {
  const email = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  const phone = process.env.NEXT_PUBLIC_CONTACT_PHONE;
  const address = process.env.NEXT_PUBLIC_CONTACT_ADDRESS;
  return (
    <LegalPage title="Contact us" updated="1 January 2027">
      <p>HealthConnect is a Nilaa AI platform operated by Go4Guru Pvt. Ltd.</p>
      <ul>
        {email && <li>Email: <a href={`mailto:${email}`}>{email}</a></li>}
        {phone && <li>Phone: {phone}</li>}
        {address && <li>Address: {address}</li>}
        <li>Jurisdiction: Chennai, Tamil Nadu, India</li>
      </ul>
      <p>For payments and refunds, include your invoice number. To report a member or content, use the Report option on the profile or post.</p>
    </LegalPage>
  );
}
