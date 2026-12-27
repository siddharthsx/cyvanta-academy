# Cyvanta membership preview

This preview accepts Razorpay Test Mode keys only. Deploy to a separate Supabase staging project and point a staging copy of index.html at it. The production site currently uses its existing one-time checkout.

1. In Razorpay Test Mode, create a monthly INR plan at ₹499 with interval 1. Set the test plan ID and test credentials in the staging Supabase function secrets. Also configure a dedicated test webhook secret. The required names are MEMBERSHIP_RAZORPAY_PLAN_ID, MEMBERSHIP_RAZORPAY_KEY_ID, MEMBERSHIP_RAZORPAY_KEY_SECRET, and MEMBERSHIP_RAZORPAY_WEBHOOK_SECRET.
2. Apply the Supabase migrations to staging. Deploy membership, membership-webhook, and the updated lab-access function there. Register the staging membership-webhook endpoint in Razorpay Test Mode for subscription.authenticated, subscription.charged, subscription.cancelled, subscription.completed, and subscription.expired.
3. Open the staging website with ?membership_preview=test and sign in with a test learner. The membership panel is on the Learning page. Prepare checkout, review the displayed first debit date, and complete Razorpay checkout with a test payment method.
4. Verify the ₹1 checkout amount and mandate authorization for each payment method you intend to enable. Confirm that a user who cancels just before the 24-hour deadline avoids the first ₹499 debit. Verify expiry, renewal, a failed renewal, webhook replay, and preservation of lifetime access.
5. The test first debit is scheduled 24 hours after the five-minute checkout link expires. Trial access expires 24 hours after confirmed authorization. The fixed provider timestamp can leave up to five minutes between trial expiry and the scheduled first debit. The exact date is displayed before checkout. The full 24-hour cancellation guarantee still requires elapsed-time provider testing. The test mandate clock permits 1,200 monthly charges. Failed provider creation or a broken save leaves a reservation for support reconciliation to prevent duplicate mandates.

Use the actual confirmed first-debit behavior and agreed mandate term when defining live terms. The preview intentionally rejects live keys. Plan and webhook creation, staged database deployment, actual provider tests, and live rollout are pending.


## Deployed progress

- Test plan created: plan_UH0OyR6kYgCrvh, INR 499 monthly.
- Test secrets stored in the project's Edge Function secret store.
- Membership schema deployed with RLS and service-only payment-event updates.
- membership and membership-webhook deployed.
- Test webhook connected for authenticated, charged, cancelled and completed events.
- Isolated API checks passed for creation, duplicate checkout, cancellation and repeated cancellation.
- Unauthenticated membership and unsigned webhook requests return 401.
- Browser checkout shows INR 1 in Test Mode.
- Full checkout authorization, access activation, elapsed cancellation-window testing, renewal payment, live credentials, live plan, and live website release remain pending.
