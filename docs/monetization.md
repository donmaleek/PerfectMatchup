# Perfect Matchup: how it makes money

Decided December 2026: Free, Plus and Black Ops; Black Ops at $50 a month; Paystack; local prices in Kenya; Incognito moves to Plus. Built: see "Memberships and payments" in the README. Items marked *later* are not built yet.

## Principles

1. **Free stays genuinely good.** The website promises that swiping, matching, chatting, compatibility, date plans and every safety feature are free. Keep that promise: a full free product is what fills the pool that paying members want access to.
2. **Charge for speed, reach and discretion, never for safety.** Verification, blocking, reporting and the safety guide are never paywalled.
3. **No ads inside the app.** Ads cheapen a premium dating brand and leak data. Revenue comes from members.
4. **One account, unlocked everywhere.** A plan bought on the web works on iPhone and Android, and the other way round. The server owns entitlements; the apps only display them.

## The plans

| | **Free** | **Plus** | **Black Ops** |
|---|---|---|---|
| Price | 0 | $9.99 / 30 days (KES 999 in Kenya) | **$50 / 30 days** (KES 6,499) |
| Swipe, match, chat, compatibility, date plans, safety | ✓ | ✓ | ✓ |
| Likes per day | 50 | Unlimited | Unlimited |
| See who liked you | 1 reveal a day | Everyone | Everyone |
| Sparks (super likes) | 1 a day | 5 a day | 10 a day |
| Rewind last swipe | | ✓ | ✓ |
| Advanced filters (faith, kids, habits, height) *later* | | ✓ | ✓ |
| Travel mode (match in another city before you go) *later* | | ✓ | ✓ |
| Boost | – (packs later) | 1 a month | 4 a month |
| Incognito (only people you like see you) | | ✓ | ✓ |
| **Discretion pack** | | | ✓ |
| **Personal matchmaker** | | | ✓ |

Add-ons for anyone: Boost packs, Spark packs, and a 30-minute Spotlight at the busiest hour of the week.

## Black Ops: discreet, assisted dating

For people who cannot be seen on a dating app (public figures, executives, the newly divorced, anyone private), and for people who are too busy to swipe.

**Discretion**
- *Invisible by default*: not in Discover, Picks or Likes for anyone until you like them first; no "active now", no exact distance.
- *Blurred until matched*: photos stay softly blurred to everyone you have not matched with.
- *Private photos* (later): a vault you unlock per match, and can take back.
- *Quiet phone*: neutral notifications ("You have a new update"). Later: an optional plain app icon and name, and screenshot blocking in the native apps.
- *Quiet billing*: set a neutral statement descriptor in the Paystack dashboard (for example "PMU Services").
- *Disappearing chats* (later): optional auto-delete after 7 or 30 days.
- *Verified only*: you only ever see and are seen by ID-verified members.

**Matchmaker**
- A named human matchmaker, introduced on day one, with a 20-minute onboarding call (voice or video) to learn what you want.
- **Three hand-picked introductions a week**, each with a note on why. Introductions are *double opt-in*: each side sees the other only after both say yes, so nobody learns you are looking unless you choose.
- Date concierge (later, run by the matchmaker by hand at first): suggests and books a venue, and checks in after.
- Feedback after each date sharpens the next picks.
- Priority support (later).

**Why it works as a business**
- One matchmaker can look after about 40 to 50 members. At $50 that is $2,000 to $2,500 a month per matchmaker, so the human service pays for itself from the first hire.
- Capacity is limited, so Black Ops is **by application with a waitlist**. Scarcity is part of the appeal, and it lets you screen for serious members.
- It is also the strongest brand story: "the app that finds you someone, discreetly."

## Other income (later)

- **Date spots**: Nairobi restaurants, lounges and experiences pay to be featured in date plans, or pay a commission on bookings. This fits the "match up, then meet up" promise.
- **Events**: ticketed, verified-only mixers, with Black Ops members invited free.
- **Gifting**: buy Plus for a friend.

## Where things live (website versus app)

- **Website**: a `/pricing` page comparing the plans, and a `/black-ops` page in a dark black-and-gold style with an **Apply** button. Buttons open the app on the right screen (the handoff is already built: `data-app="/membership?plan=plus"`).
- **App**: a Membership screen (your plan, upgrade, receipts, cancel) and gentle upgrade moments: tapping a blurred "liked you", running out of likes, or turning on Incognito.
- **Server**: a subscription record per member (plan, status, renews on, provider, receipt) and feature checks in the API itself, not just the screens.

## Payments

- **Kenya needs M-Pesa.** **Paystack** takes M-Pesa and cards for a Kenyan business; Flutterwave is the alternative. Stripe does not accept Kenya-registered businesses directly. M-Pesa does not auto-renew like a card, so treat M-Pesa purchases as paid periods with a reminder and a one-tap STK push to renew.
- **Web first.** The web app is live today and web payments avoid the 15 to 30% app-store fee.
- **App stores.** Apple and Google require their own in-app purchase for digital extras sold inside the native apps (Plus, and the discretion features of Black Ops). When the native apps ship, add in-app purchase (for example through RevenueCat) so that whatever someone buys in any place unlocks the same account. Check with Apple whether the matchmaker service can count as a person-to-person service.
- **Legal.** Terms need auto-renewal, cancellation and refund wording (the refund window is still a placeholder in the Terms). The FAQ answer "Is Perfect Matchup free?" should mention Plus and Black Ops.

## Decisions made

1. Black Ops: $50 a month (KES 6,499).
2. Payments: Paystack.
3. Plans: Free, Plus, Black Ops.
4. Prices: KES in Kenya, USD elsewhere.
5. Incognito: part of Plus.

Refund window: 14 days from the payment (in the Terms).

Still open: the Paystack statement descriptor.
