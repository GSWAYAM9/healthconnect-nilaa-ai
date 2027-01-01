# Super Admin guide

Admins are the emails in `ADMIN_EMAILS`. Open **Me → Admin** (`/dashboard/admin`). Every action below is written to the **Audit log**.

| Tab | What you can do |
|---|---|
| Overview | Members, verified/suspended, paying members, revenue this month, activity, 30-day sign-ups, members by category; alerts for pending verifications, reports and adverts |
| Members | Search; change a member's category (e.g. Nurses → Pharmacists); verify/unverify; suspend (signs them out everywhere) / reinstate |
| Verification | Open the registration certificate, approve (adds the ✓) or reject with a reason |
| Reports | Member reports about people and content; dismiss, remove the content, or suspend the member |
| Moderation | Items the moderation AI held back (approve or delete); suspicious accounts; latest jobs, listings and posts |
| Ads | Approve paid adverts (they go live for the chosen days) or reject (automatic full refund); stop a live advert |
| Payments | All payments with filters; refund all or part; "Check with Razorpay" for unconfirmed orders; settlements due to course providers, organisers and consultants → record a payout with the bank reference; CSV export |
| Revenue | HealthConnect-only revenue by month and source: collected, platform revenue, GST, refunds, referral payouts, amount owed to providers |
| Plans | Create/edit premium plans per member type (price, period, free trial, auto-renew, included features); hide a plan |
| Pricing & settings | Free/paid switch for every monetised feature; prices; featured/urgent days; commission %; GST; referral %; free-plan limits; platform features on/off; invoice company details; Nilaa Healthcare AI page text |
| Coupons | Percentage or flat coupons, per feature, with usage limit and expiry |
| CME / Events | Publish official courses (with CME credits) and events |
| Enrolments & demos | Nilaa Healthcare AI demo requests; all course enrolments and event registrations |
| Notify | Send an in-app notification (and optionally email) to everyone or one member type |
| Audit log | Who did what and when |

## Money rules
- Prices entered are **before GST**; GST is added at checkout when enabled. Intra-state invoices show CGST + SGST, inter-state IGST
  (based on the buyer's GSTIN vs the company GSTIN).
- For courses, events and consultations the platform collects the full amount, keeps the commission % set when the sale happens,
  and owes the rest to the provider (Payments → Settlements).
- Referral share = the set % of the platform's revenue from payments made by referred members.
- Free-plan limits (job posts, quotations per month): 0 means unlimited. Plans with "Unlimited …" features lift them.
