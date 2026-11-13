# Dynamic pricing and learner reviews

## Current configuration
- Reference price: ₹999 (`regular_price_paise = 99900`)
- Current selling price: ₹499 (`current_price_paise = 49900`)
- No automatic expiry. The offer remains at the current price until you manually change it.

## Supabase migration
Run `supabase/migrations/202611130002_dynamic_pricing_reviews.sql` in the Supabase SQL Editor **after** the existing commerce migration. It creates:
- `cyvanta_pricing`: one public read-only pricing row; edits are made by you in Supabase Table Editor.
- `cyvanta_reviews`: authenticated submissions default to `pending`; public visitors can only read `approved` reviews.
- A relaxed order amount constraint so future price changes are accepted.

## Change the price yourself
1. Open Supabase Dashboard → Table Editor → `cyvanta_pricing`.
2. Edit the single row (id `1`).
3. Keep `regular_price_paise` at `99900` for ₹999.
4. Change `current_price_paise` to the desired amount in paise. Examples: ₹499 = `49900`; ₹599 = `59900`; ₹799 = `79900`.
5. Save. The website reads the new price on page load. The order-creation function reads the same value on the server, and payment verification compares Razorpay's captured amount with the saved order amount.

Do not change only the website text or frontend JavaScript to change the price. The Supabase row is the source of truth for checkout.

## Review moderation
- A learner must sign in to submit a review.
- New reviews are stored as `pending` and are not publicly visible.
- In Supabase Table Editor → `cyvanta_reviews`, review the text and change `status` to `approved` to publish it, or `rejected` to keep it hidden.
- The three homepage sample reviews are clearly marked as examples and are replaced by approved submissions once any approved reviews exist. They are not represented as real student feedback.

## Deployment reminder
This ZIP contains updated frontend and Edge Function source. The migration and Edge Functions still need to be applied/deployed to Supabase, and the site ZIP needs to be deployed to Cloudflare Pages. Nothing has been deployed by this build.
