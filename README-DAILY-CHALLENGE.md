# Daily Challenge

The Daily Challenge and Challenge admin pages use the `cyvanta_daily_challenge` authenticated RPC. The contest data lives in the unexposed `cyvanta_challenge` schema. Keep the private question seed outside this public repository and every Pages deployment output.

## Setup and launch

1. Apply the daily challenge migration and load the private question seed into the same Supabase project. The migration starts with an inactive schedule.
2. Sign in as the academy owner and open **Daily Challenge → Challenge admin**. Review the 30 days, their answer keys, and the season terms before scheduling a first day. Scheduling is an explicit, one-time action. A date in the future opens at midnight IST. Choosing today opens the first round immediately if at least five minutes remain before midnight IST.
3. The current day is calculated using the database clock and Asia/Kolkata time. No daily edits or scheduled tasks are required. Registration stops 150 seconds before each day closes. The season ends after Day 30.
4. Past results are settled when an eligible learner or the owner opens a closed round. Use the owner dashboard to review the winners. After paying a winner separately, record the transfer reference. The application never sends money.

## Scoring and prizes

- Anyone can browse today’s questions and choices without submitting answers. The correct answer is revealed in the timed round after a response locks. Future rounds are visible only in Challenge admin. Public standings use learner aliases and refresh every 30 seconds while the page is visible. The round selector appears after more than one round is available.
- A candidate must have an active All Access entitlement linked to a verified, unrefunded ₹499 order.
- There is one attempt per account and day. Each question is timed from issuance, and the database accepts the first valid submitted choice within 15 seconds. Timed-out questions score zero. A submitted answer is locked and receives immediate feedback.
- Completed attempts rank by score, then the sum of elapsed times on correct answers, then completion time. Highest-score ties share the ₹1,000 prize. Any indivisible paisa are allocated in leaderboard order. The board uses pseudonyms. Only the owner can see winner contact details.
- All candidates see the same daily round. Immediate feedback means candidates could share answers. Daily prize administration still requires owner review.

## Photo credit

`assets/images/challenge-cast-01.webp` is a resized WebP conversion of [Christian Slater & Rami Malek in 2015](https://commons.wikimedia.org/wiki/File:Christian_Slater_%26_Rami_Malek_in_2015.jpg) by Dominick D, licensed under [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/).
