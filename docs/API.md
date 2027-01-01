# API reference

All endpoints are under the app's domain. Authentication uses the Better Auth session cookie unless noted. Most member actions are
Next.js Server Actions (form posts) rather than public APIs; the HTTP endpoints are:

## Auth (Better Auth)
`/api/auth/*` — sign-up/sign-in (email + password, Google), sessions, password reset. Protected fields (`verified`, `suspended`,
`referralCode`) cannot be set by members.

## Posts & media
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/posts` | Create a post / article / repost. Body `{ kind, title?, content, tag?, media: Media[], shareOf? }` |
| DELETE | `/api/posts?id=` | Delete own post |
| GET | `/api/posts/feed?tab=foryou|network|user&cursor=` | Feed page |
| POST | `/api/posts/:id/like`, `/api/posts/:id/comments` | Like, comment |
| POST | `/api/media/image` | Upload a post photo (data URL) |
| POST | `/api/media/video` | Vercel Blob client-upload token for videos |
| POST | `/api/docs` | Upload a document (multipart: `file`, `purpose=post|verification`), ≤ 4 MB |
| GET | `/api/docs/:id` | Download (verification documents: owner and admins only) |
| GET | `/api/news?offset=&refresh=1` | Health news for the feed |

## Search (AI, live web)
| GET | `/api/jobs/global?category=doctor|nurse|allied|administrative&country=&state=&city=&keywords=&lane=1..15` | Live vacancies |
| GET | `/api/tenders/global?category=&custom=&country=&state=&city=&keywords=&lane=` | Live hospital tenders (vendors, admins) |

## Payments
| Method | Path | Purpose |
|---|---|---|
| POST | `/api/pay/order` | Start a purchase. Body `{ purpose, refId, coupon?, gstin? }`; purpose = `plan | featured_job | urgent_job | ad | enquiry | course | event | booking`. The server prices it. Returns `{ kind: "order", orderId, amount, keyId }`, `{ kind: "subscription", subscriptionId }` or `{ kind: "free" }` |
| POST | `/api/pay/verify` | Razorpay Checkout result `{ razorpay_order_id | razorpay_subscription_id, razorpay_payment_id, razorpay_signature }`; signature checked with the key secret, then fulfilled once |
| POST | `/api/pay/webhook` | Razorpay webhook (no cookie; `x-razorpay-signature` HMAC with `RAZORPAY_WEBHOOK_SECRET`). Idempotent by event id |
| GET | `/api/pay/reconcile?id=` | Admin: ask Razorpay about an unconfirmed order |
| GET | `/invoice/:id` | Printable tax invoice / receipt (owner or admin) |

## Exports & other
| GET | `/api/export/participants?type=event|training&id=` | CSV of participants (organiser or admin) |
| GET | `/api/export/payments` | CSV of all payments (admin) |
| GET | `/api/ads/click?id=` | Counts an advert click and forwards to its link |
| GET | `/api/health` | Health check (database reachable, tables present) |
