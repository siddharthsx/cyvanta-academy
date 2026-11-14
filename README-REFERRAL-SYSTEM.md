# Cyvanta Academy referral programme

## What this adds
- Open promoter registration for signed-in learner accounts.
- Unique `CYV...` referral code and shareable `?ref=` link.
- Click, verified conversion and commission dashboard.
- ₹200 commission (20,000 paise) created only after the matching Cyvanta order is marked paid by the existing Razorpay verification/webhook flow.
- Seven-day pending period, owner approval and manual UPI/bank payout recording.
- Self-referrals are rejected. Failed/cancelled payments do not create commissions.
- A processed refund reverses unpaid/approved commissions and revokes access even for a partial refund.

## Deployment order
1. Back up the current repository and Supabase database before changing production.
2. Run `supabase/migrations/202611150001_referral_system.sql` in Supabase SQL Editor. It depends on the existing Cyvanta migrations 001-007 having already been applied.
3. Commit and deploy the updated `index.html` to Cloudflare Pages.
4. From this repository root, deploy the updated Edge Functions:
   - `npx.cmd supabase functions deploy create-order`
   - `npx.cmd supabase functions deploy verify-payment`
   - `npx.cmd supabase functions deploy razorpay-webhook`
5. Do not change or expose `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, or Supabase service-role secrets. Existing secrets are reused.

## Owner workflow
- Sign in using the configured owner account `siddharths0459@gmail.com`.
- Open **Refer & earn**. Create a promoter link for the owner account if desired; this also exposes the owner commission controls.
- Pending commissions cannot be approved until the seven-day hold has elapsed.
- Approve or reject a commission after checking the referred purchase and refund history.
- Pay manually by UPI/bank transfer, then choose **Mark paid** and enter the UTR/transfer reference. The app records the reference; it does not initiate bank transfers.

## Important operational notes
- The commission is a fixed ₹200 per eligible paid order, not a percentage of sale price.
- The referral code is attached to the first new order created after the referral link is opened; it is cleared from the browser after order creation.
- Referral click counts are approximate and can include repeat visits/bots; do not use clicks as a payout metric.
- Existing payment capture and refund webhook verification remains in place. The updated refund finalizer revokes access on any processed refund, including partial refunds.
- Test the migration and a complete referral purchase/refund flow in a non-production Supabase/Razorpay environment before relying on it for payouts.
