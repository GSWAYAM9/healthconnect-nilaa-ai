# Test report

Environment: local production build (`npm run build && npm start`), PostgreSQL 16, Chrome (Puppeteer), a local mock of the Razorpay
API with real HMAC signatures, test accounts for every role (doctor, nurse, medical student, hospital, vendor, training centre, admin).
Static checks: `npx tsc --noEmit` (0 errors), `npm run lint` (0 errors), `npm run build` (success).

## Page crawl
Every dashboard page and admin tab opened for each of the 7 accounts (46–50 pages each): all returned 200 with no application errors
and no leftover wording from the EduConnect codebase.

## Feature flows (all passed)
**Network & trust** — messaging refused before connecting · connection request → pending → accepted · message after acceptance ·
block stops messaging and appears in Blocked · PDF upload and document post · repost shows the original · document download for members ·
global search finds posts and people · report → admin queue → dismiss · verification request → document visible only to owner/admin →
admin approves → ✓ badge · members cannot set verified/suspended/referral code themselves · suspension signs the member out → reinstate ·
audit log entries written.

**Payments & monetisation** — paid course: ₹1,000 + 18% GST = ₹1,180; 10% commission; 10% referral share to the referrer; invoice number;
enrolment confirmed · seat limit enforced · invoice shows CGST/SGST and is hidden from others (404) · provider earnings due ₹900 →
settlement recorded → due ₹0 · ticketed event confirmed through the webhook; duplicate webhook ignored; forged webhook rejected ·
paid consultation: booking waits for payment → paid → provider confirms → completes → client reviews; provider notified ·
plan with 14-day trial: trial starts without payment, refused for other member types, featured job included by the plan, urgent job paid;
Featured/Urgent badges shown · 100% coupon makes an advert free, coupon usage counted, admin approves, targeted members see the sponsored
post and others don't · admin refund → payment refunded and enrolment cancelled · enquiry charges on: lead contact hidden → vendor pays →
contact shown · cannot buy promotion for someone else's job · reconciliation confirms a paid-but-unverified order · revenue report and
payments CSV.

## Bugs found and fixed during testing
- Admin approve/reject and report dismiss/remove buttons shared one form and the chosen action was not received; each decision now has its own form.
- Any signed-in member could cancel another member's booking; cancellation is now limited to the client or the provider.
- Zero amounts in earnings and reports showed "Free"; they now show ₹0.
- Plan button offered a free trial again after the trial was used.

## Not testable locally
Live Razorpay Checkout window (uses checkout.razorpay.com) and real bank settlement, Razorpay Subscriptions renewals, Resend email and
WhatsApp delivery, Google sign-in and live Gemini search. These need the production keys and should be checked during acceptance testing
with Razorpay test keys first.
