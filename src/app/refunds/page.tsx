import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Refund & Cancellation Policy – HealthConnect" };

export default function RefundsPage() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <LegalPage title="Refund & Cancellation Policy" updated="1 January 2027">
      <p>This policy covers payments made on HealthConnect. Payments are processed securely by Razorpay. Prices are shown before tax; GST is added at checkout where applicable.</p>
      <h2>Membership plans</h2>
      <ul>
        <li>You can cancel auto-renewal at any time from Plans &amp; Billing. Your plan stays active until the end of the period you paid for.</li>
        <li>If you are not satisfied, ask for a refund within 7 days of your first payment for a plan and we will refund it in full, provided the plan&apos;s paid features have not been substantially used. Renewals are not refundable once the new period starts.</li>
      </ul>
      <h2>Featured jobs, urgent jobs and adverts</h2>
      <ul>
        <li>Adverts that are not approved are refunded in full automatically.</li>
        <li>Once a job is featured or an advert is live, the promotion is not refundable, except where HealthConnect removes it in error.</li>
      </ul>
      <h2>Courses, events and consultations</h2>
      <ul>
        <li>These are provided by the training centre, organiser or consultant who lists them. Each provider may publish its own cancellation terms on the listing; where none are stated, the rules below apply.</li>
        <li>If the provider cancels, declines your booking or cancels your registration, you receive a full refund automatically.</li>
        <li>You can cancel a consultation booking before the provider confirms it for a full refund. After confirmation, contact the provider; refunds are at the provider&apos;s discretion unless the session did not take place.</li>
        <li>Event tickets and course fees are refundable up to 7 days before the start date on request; after that, at the provider&apos;s discretion.</li>
      </ul>
      <h2>Business enquiries</h2>
      <p>Unlocking a buyer&apos;s contact details is non-refundable once the details have been shown, except where the enquiry is shown to be fake or spam.</p>
      <h2>How refunds are paid</h2>
      <p>Approved refunds go back to the original payment method through Razorpay, usually within 5–7 working days. Duplicate payments are always refunded in full.</p>
      <h2>Contact</h2>
      <p>For refund requests or payment questions, write to {contact ? <a href={`mailto:${contact}`}>{contact}</a> : "the contact email on our Contact page"} with your invoice number.</p>
    </LegalPage>
  );
}
