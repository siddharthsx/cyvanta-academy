# Cyvanta membership test status

The public website still uses its existing one-time checkout. This branch adds a membership preview enabled only by `?membership_preview=test`, accepting Test Mode credentials only.

## Configuration

- Existing Supabase project hookefjihmdkiudvczyu; dedicated membership tables/functions added.
- Monthly INR 499 test plan: plan_UH0OyR6kYgCrvh.
- Dedicated credentials and webhook secret stored in Edge Function secrets, never committed.
- Membership endpoint validates Supabase Auth itself. Webhook validates Razorpay HMAC.
- RLS and service-only payment updates; existing lifetime entitlements preserved.
- Existing lab-access function unchanged. This branch tries the new authenticated membership access route first.

## Verified

- API creation, duplicate checkout reuse, cancellation, repeated cancellation.
- Actual INR 1 captured in Test Mode: pay_UHAbhq4ZowmVsQ on sub_UHAY9KcKuCiel7.
- Mandate authorization confirmed in Razorpay.
- Authentication events omit payment entity. Server now verifies matching paid signup invoice and captured INR 1 payment through Razorpay API.
- Authenticated reconciliation granted trial until 2026-12-28T18:30:12Z.
- Browser opened premium Networking Fundamentals module.
- Website cancellation confirmed provider cancellation and preserved remaining trial. Test mandate is cancelled.
- Rolled-back database assertions proved expiry denies access and a recorded monthly charge grants access.
- Unauthenticated membership/unsigned webhook return 401. Frontend syntax passes.

## Unresolved before live rollout

- Razorpay Charge as success returned failure twice in Test Mode. No captured INR 499 renewal or renewal webhook verified. Paid access correctly remains unset.
- Corrected authentication webhook retry and cancellation delivery both returned 200 and persisted events. Reconciliation was independently verified.
- Exact 24-hour cancellation boundary requires elapsed-time testing.
- First debit is fixed 24 hours after five-minute checkout expiry. Trial starts at verified signup payment time, leaving up to five minutes before debit. Exact debit date displayed before checkout.
- Expired unpaid checkouts require support reconciliation before another attempt; check provider and payment records before resetting a customer.
- Test mandate allows 1,200 monthly payments. Final live mandate duration/terms pending.
- Live keys, plan, webhook, public pricing replacement, and rollout pending. Do not merge as completed live billing.

Use an isolated learner and documented subscription test cards for continuing tests. Verify successful renewal, failure, webhook replay, cancellation boundary, and expiry before enabling Live Mode.

