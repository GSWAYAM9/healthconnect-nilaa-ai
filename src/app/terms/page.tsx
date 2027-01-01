import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Terms of Service – HealthConnect" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="1 January 2027">
      <p>
        These terms apply to your use of HealthConnect, a Nilaa AI platform. By creating an account
        you agree to them.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>Give accurate information about yourself, your professional qualifications and the hospital, clinic or business you represent.</li>
        <li>Keep your password private. You are responsible for activity on your account.</li>
        <li>Never post or send information that identifies a patient.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>Post false or misleading vacancies, listings, prices, qualifications or medical claims.</li>
        <li>Offer prescription medicines or regulated devices without the licences the law requires.</li>
        <li>Send spam or unsolicited bulk messages to members.</li>
        <li>Harass, impersonate or discriminate against anyone.</li>
        <li>Upload unlawful content or content you do not have the right to share.</li>
        <li>Attempt to access other members&apos; data or disrupt the service.</li>
      </ul>
      <p>We may remove content or suspend accounts that break these rules.</p>

      <h2>Listings and transactions</h2>
      <p>
        Jobs, vendor products, CME programmes and events are offered by the hospitals, vendors and organisers who list
        them. Agreements you make with them, including employment, purchases and bookings, are between you and them.
        Check details such as prices, dates, eligibility, licences and product approvals directly with the provider before committing. HealthConnect does not verify medical registrations or device approvals.
      </p>

      <h2>Payments, commissions and refunds</h2>
      <p>
        Paid features, plans, tickets, course fees and consultations are charged in Indian rupees through Razorpay, with GST where applicable.
        For courses, events and consultations sold by other members, HealthConnect collects the payment, keeps the commission shown when the
        listing is created and settles the rest to the provider. Refunds follow our <a href="/refunds">Refund &amp; Cancellation Policy</a>.
      </p>

      <h2>Verification</h2>
      <p>The verified tick means HealthConnect reviewed the registration or licence details a member submitted. It is not an endorsement, and you should still check credentials before hiring or buying.</p>

      <h2>AI features</h2>
      <p>
        The platform&apos;s AI features (matching, writing help and live web search for jobs, tenders and news) work automatically
        and can make mistakes. Review AI output before relying on it for decisions about hiring or purchasing. HealthConnect
        does not give medical advice.
      </p>

      <h2>Your content</h2>
      <p>
        You keep ownership of what you post. You allow us to store and display it on the platform so the service works.
      </p>

      <h2>Availability and liability</h2>
      <p>
        We work to keep the service available and secure but provide it as is, without guarantees of uninterrupted
        operation. To the extent the law allows, we are not liable for indirect losses arising from use of the platform
        or from arrangements made between members.
      </p>

      <h2>Ending your account</h2>
      <p>You can stop using the service at any time and ask us to delete your account.</p>

      <h2>Changes</h2>
      <p>We may update these terms. We will show the new date at the top and, for significant changes, tell members.</p>
    </LegalPage>
  );
}
