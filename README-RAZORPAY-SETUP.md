# Cyvanta Academy — Phase 2 setup

## Commercial model implemented in this package
- ₹499 one-time payment for all 12 learning modules and unlimited SOC Simulation Lab access.
- One five-minute Simulation Lab trial per signed-in account.
- Certificate eligibility: 130 completed lessons and average recorded lesson quiz score of at least 70/100.
- Module 01 remains free.

## Important: do not paste secrets into index.html
The browser only receives the Razorpay Key ID. Keep `RAZORPAY_KEY_SECRET` and `SUPABASE_SERVICE_ROLE_KEY` in Supabase Edge Function secrets.

## Supabase setup
1. Open Supabase → SQL Editor.
2. Run `supabase/migrations/202611130001_commerce_certificates.sql`.
3. Deploy these Edge Functions: `create-order`, `verify-payment`, `lab-access`, `issue-certificate`.
4. Set Edge Function secrets:
   - `RAZORPAY_KEY_ID` = Razorpay Key ID (test key first)
   - `RAZORPAY_KEY_SECRET` = Razorpay Key Secret
   - Supabase provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to deployed functions; verify these are available in the function environment.
5. Keep Razorpay in Test Mode until end-to-end tests pass.

## Razorpay dashboard setup
1. Create/activate the Razorpay account and complete required KYC/business verification.
2. Generate Test Mode API keys.
3. Configure the business name as Cyvanta Academy and the product description as online cybersecurity education/training.
4. Add your public support email, refund/cancellation policy, terms, privacy policy and contact details to the website before going live.
5. Do not use live keys until test payments, failed payments, duplicate callbacks, refunds and access revocation/support procedures have been tested.

## Payment flow
1. Signed-in learner clicks Unlock.
2. `create-order` creates a server-side ₹499 INR Razorpay order and stores its user association.
3. Razorpay Checkout opens in the browser.
4. Checkout returns order/payment/signature values.
5. `verify-payment` validates the HMAC signature server-side, checks the order belongs to the signed-in user and grants the all-access entitlement.
6. The website refreshes entitlement from Supabase. No localStorage flag can grant paid access.

## Five-minute lab trial
- Learner must sign in.
- First `lab-access` call starts a server-timestamped five-minute trial.
- Trial is one-time per account; the server returns its expiry.
- When the expiry is reached, the client locks the lab UI and presents the ₹499 unlock prompt.
- An active all-access entitlement bypasses the trial and grants unlimited lab access.

## Certificate
- Learner must have 130 unique completed lesson records in `lesson_progress` and an average recorded quiz score of at least 70.
- `issue-certificate` checks progress server-side and creates one immutable certificate record per learner.
- Certificate verification should be exposed as a public read-only endpoint/page before public launch. Do not expose the service-role key.

## Database assumptions to confirm
The existing `lesson_progress` table must include `user_id`, `module_slug`, `lesson_slug`, `completed` and `quiz_score`, with a unique constraint on `(user_id,module_slug,lesson_slug)` recommended. This package intentionally does not change the existing lesson progress schema or the Simulation Lab engine.

## Before production
- Add/confirm RLS policies on `lesson_progress` so users can read/write only their own rows.
- Use Razorpay webhooks as an additional reconciliation path for payment captured/refunded events. Signature verification for webhooks must use a separate `RAZORPAY_WEBHOOK_SECRET`.
- Add refund and support workflows; handle chargebacks and account deletion.
- Complete a full browser QA pass on desktop and mobile.

## Retry-safe payment finalization (required before checkout testing)
1. In Supabase → SQL Editor, run `supabase/migrations/202611130005_retryable_payment_finalization.sql`.
2. Confirm the SQL editor reports success. This creates `cyvanta_finalize_payment`, a service-role-only database function that updates the order and grants the entitlement in one transaction.
3. From the project folder, deploy the updated verifier:
   `npx.cmd supabase functions deploy verify-payment`
4. The updated verifier re-checks the captured payment with Razorpay on every attempt and calls the atomic database function. If access activation fails, the order/entitlement transaction rolls back and the learner can retry verification without paying again.
5. The checkout page now retains the Razorpay callback response in memory and displays a **Retry payment verification** action if the first verification attempt fails. It does not initiate a second charge.
6. Keep `CYVANTA_CHECKOUT_ENABLED` set to `false` until the full course is published and the end-to-end test plan is completed. Deployment alone is not proof that payment checkout is ready for customers.
