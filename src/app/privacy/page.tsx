import { LegalPage } from "@/components/LegalPage";

export const metadata = { title: "Privacy Policy – HealthConnect" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="1 January 2027">
      <p>
        HealthConnect is a Nilaa AI platform for doctors, nurses, allied health professionals, hospitals, clinics and
        healthcare vendors. This policy explains what information we collect, why, and the choices you have.
      </p>

      <h2>Information we collect</h2>
      <ul>
        <li><strong>Account details</strong> you give us when you register: name, email, phone, country, city, account type, designation, hospital, workplace or company, specialty, facility type, number of beds, experience, website, bio and interests.</li>
        <li><strong>Verification details</strong>: the registration or licence number and document you submit to get verified. Documents are visible only to you and administrators.</li>
        <li><strong>Payments</strong>: what you bought, amounts, GST details you provide, invoices and refund records.</li>
        <li><strong>Content you create</strong>: posts, messages, job vacancies and applications, vendor listings, quotation requests, purchase requirements, events, registrations and CME enrolments.</li>
        <li><strong>AI conversations</strong> with the Vendor Assistant and requests to the AI writing tools.</li>
        <li><strong>Technical data</strong> needed to keep you signed in and protect the service, such as session cookies, IP address, approximate location and device type.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run your account and the features you use, and to show your profile to other members of the network.</li>
        <li>To match you with members, jobs, vendors, requirements and CME programmes.</li>
        <li>To pass your enquiries, applications and quotation requests to the hospital, vendor or member you contacted.</li>
        <li>To secure the platform, prevent abuse and send account emails such as password resets.</li>
      </ul>

      <h2>Who processes your data</h2>
      <ul>
        <li><strong>Supabase</strong> stores the platform database.</li>
        <li><strong>Vercel</strong> hosts the website.</li>
        <li><strong>Our AI service provider</strong> processes the requests you send to the platform&apos;s AI features, together with the platform data needed to answer them.</li>
        <li><strong>Better Auth</strong> provides sign-in, account security and account emails.</li>
        <li><strong>Razorpay</strong> processes payments. We never see or store your card, UPI or bank details; we keep the payment reference, amount and invoice.</li>
        <li>When switched on, <strong>Resend</strong> delivers notification emails and the <strong>WhatsApp Business Platform</strong> delivers WhatsApp updates to members who opt in.</li>
      </ul>
      <p>We do not sell your personal information and we do not show advertising.</p>

      <h2>What other members can see</h2>
      <p>
        Your name, account type, designation, organisation, location, specialty, experience and bio are visible to signed-in
        members. Your email is shared only with the hospitals, vendors or members you apply to or send a request to.
      </p>

      <h2>Patient information</h2>
      <p>
        HealthConnect is a professional network, not a medical record system. Do not post or send information that
        identifies a patient. Content that appears to identify a patient may be held back or removed.
      </p>

      <h2>Cookies</h2>
      <p>We use only the cookies needed to keep you signed in and secure. We do not use advertising cookies.</p>

      <h2>Your choices</h2>
      <ul>
        <li>You can edit your profile at any time from Profile &amp; settings.</li>
        <li>You can delete your own posts, listings and requirements.</li>
        <li>You can ask us to export or delete your account and data using the contact details below.</li>
      </ul>

      <h2>Retention and security</h2>
      <p>
        We keep your data while your account is active and delete it when you ask us to, unless we must keep it to meet
        a legal obligation. Data is transferred over encrypted connections and access is limited to what is needed to run
        the service.
      </p>

      <h2>Who can join</h2>
      <p>
        Accounts are for adults acting as healthcare professionals or for healthcare organisations and businesses.
      </p>

      <h2>Changes</h2>
      <p>We will update this page if our practices change and show the new date at the top.</p>
    </LegalPage>
  );
}
