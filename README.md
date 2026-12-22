# Perfect Matchup

A dating app that combines the best features of Tinder, Bumble, Hinge, OkCupid and Coffee Meets Bagel, plus features of its own. One codebase builds the **iPhone app, the Android app and the web app**. Behind them are a Node.js API with PostgreSQL, and a public **website** with privacy, terms and safety pages.

**Brand:** raspberry rose `#D81B4F`, deep `#9E0F38`, blush `#FFF0F3`, Spark gold `#FFC83D`. Type is Sora (headings) and DM Sans (text). The logo is a heart with a check mark in `brand/logo.svg`. If you change it, run `node brand/make-assets.mjs` to regenerate the app icons, splash screen, favicons and link-preview image.

```
PerfectMatchup/
├── app/        Expo (React Native) app → iOS, Android and web
├── server/     Node.js API: accounts, matching, chat (Socket.IO), uploads, admin
├── site/       public website: home, safety, privacy, terms
├── brand/      logo and the script that generates every icon
├── deploy/     Caddyfile, web image, server setup, backup and update scripts
├── docker-compose.yml   production stack (Postgres + API + Caddy with automatic HTTPS)
└── prototype/  the original clickable demo page
```

## Features

| Feature | Inspired by | Where |
|---|---|---|
| Swipe right, left or up on cards, with photos you tap through | Tinder | Discover |
| Spark (super like), 3 a day | Tinder | Discover |
| Rewind your last swipe | Tinder | Discover |
| Boost: be a top profile nearby for 30 minutes | Tinder | Discover |
| See who liked you (blurred, 3 free reveals a day) | Tinder | Picks |
| Photo verification with a blue check (reviewed by an admin) | Tinder, Bumble | Profile |
| 24-hour match timer with a one-time extension | Bumble | Chats |
| Opening Moves: your question starts the chat | Bumble | Edit profile, chat |
| Dating and Friends modes | Bumble | Profile |
| Prompts, and liking a specific answer with a comment | Hinge | Profile view |
| Most compatible daily pick, after-date feedback | Hinge | Picks, Profile |
| Compatibility questions with a real match percentage | OkCupid | Vibe |
| A few curated picks a day with a countdown | Coffee Meets Bagel | Picks |
| Icebreaker suggestions | Coffee Meets Bagel | Chat |
| **This or That** game between two matches | Original | Chat |
| **Date planner**: suggests ideas from shared interests; accept with one tap | Original | Chat |
| **Date safety**: share your plan, video date first, report, unmatch | Original | Chat |
| **In-app voice and video calls**: ringing, accept or voice-only, picture in picture, mute, flip camera, conversation ideas during the call, call history with call back | Original | Chat |
| Live chat: typing dots, delivered and seen receipts, online status, reactions (hold a message, or double-tap for ❤️), day separators, push notifications | All | Chat |
| Report and block (blocks at once), admin moderation, bans | Required by app stores | Profile view, Admin |
| Delete account, password reset by emailed code | Required by app stores | Profile, Sign in |

Calls happen inside the app between matches only, so nobody shares a phone number. They are peer to peer (WebRTC) and never recorded: sound and video go straight between the two phones, through the `turn` relay on your server only when a network blocks a direct path. The chat socket carries the ringing. A call that rings for 35 seconds without an answer becomes a missed call, and the caller's phone gets a push notification "X is calling" when the app is closed. Incognito and Black Ops members never show as online.

## Put it on your Contabo server

You need a domain name (for example `yourdomain.com`) and SSH access to the server, which should run Ubuntu 22.04 or newer with at least 4 GB of RAM. The **website** is served on `yourdomain.com`, and the **app and API** on `app.yourdomain.com`.

1. **Point the domain at the server.** At your domain registrar, add three DNS **A records** with your Contabo server's IP address: `yourdomain.com` (often written `@`), `www` and `app`.
2. **Copy the project to the server.** For example, from this computer:
   ```bash
   rsync -av --exclude node_modules --exclude .expo --exclude dist PerfectMatchup/ root@YOUR_SERVER_IP:/opt/perfectmatch/
   ```
   Pushing it to a private GitHub repository and running `git clone` on the server also works, and makes updates easier.
3. **Run the setup script** on the server:
   ```bash
   ssh root@YOUR_SERVER_IP
   cd /opt/perfectmatch
   bash deploy/setup-server.sh yourdomain.com you@yourdomain.com
   ```
   The script:
   - installs Docker
   - opens ports 22, 80 and 443, and the call relay ports (3478, and 49160 to 49200 udp)
   - adds swap memory
   - generates secure secrets into `.env`
   - builds and starts everything
   - schedules nightly backups

   HTTPS certificates are issued automatically.
4. **Add email settings.** Open `/opt/perfectmatch/.env` and fill in `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` from any email provider (Brevo, Mailgun, Postmark, Amazon SES, or your host's mail). Then run `docker compose up -d`. Password reset emails are sent only once this is done.
5. **Fill in the legal pages.** In `site/privacy.html` and `site/terms.html`, the details only you can supply are highlighted in yellow: company name, address, contact email, effective date and governing law. Have a lawyer review both pages before launch. Then run `./deploy/update.sh`.
6. Open `https://yourdomain.com` for the website and `https://app.yourdomain.com` for the app. **Sign up with the email you gave the script**. That account gets the **Admin tools** button on the Profile tab, where you review reports and approve verification selfies.

**Updating** after code changes: `./deploy/update.sh`. It backs up first, then rebuilds.
**Backups** run nightly into `/opt/perfectmatch/backups` and are kept for 14 days. Copy them off the server regularly, because a backup on the same server doesn't protect you if the server is lost.
**Logs:** `docker compose logs -f api`

### The live server (shared with other sites)

The production server already runs other sites behind its own **nginx**, so Perfect Matchup runs there the same way they do, not with Docker (Docker's Caddy would fight nginx for ports 80 and 443):

| What | Where |
|---|---|
| Code, one folder per release | `/opt/perfectmatchup-releases/<release>`, with `/opt/perfectmatchup/current` pointing at the live one |
| Secrets (database, JWT, TURN, SMTP, Paystack) | `/opt/perfectmatchup-secrets/perfectmatchup.env` (only root can read it) |
| API | pm2 process `perfectmatchup-api` on `127.0.0.1:4230`, started from `/opt/perfectmatchup/ecosystem.config.cjs` |
| Database | the server's PostgreSQL 16, database and user `perfectmatchup` |
| Photos | `/opt/perfectmatchup-data/uploads` (kept between releases) |
| Website and web app | nginx: `/etc/nginx/conf.d/perfectmatchup.conf` serves `site/` on perfectmatchup.com and `app/dist` plus the API on app.perfectmatchup.com |
| Call relay | coturn (`/etc/turnserver.conf`), ports 3478 and 49160 to 49200 udp |
| Backups | `/opt/perfectmatchup/backup.sh` at 03:25 nightly into `/opt/perfectmatchup-backups`, kept 14 days |

**HTTPS:** certbot issued one certificate for perfectmatchup.com, www and app (`certbot --nginx -d perfectmatchup.com -d www.perfectmatchup.com -d app.perfectmatchup.com`); the certbot timer renews it automatically.

**A new release:** build the web app (`cd app && EXPO_PUBLIC_SITE_URL=https://perfectmatchup.com npx expo export --platform web --output-dir dist`), copy `server/` (without `node_modules`, `.env` or the local `.devdb` database), `site/` and `app/dist` into a new release folder. In its `server/` run `npm ci --omit=dev && npx prisma generate`, then `npx prisma db push` with `DATABASE_URL` from the secrets file. Then point `current` at the release and run `pm2 restart perfectmatchup-api`. To roll back, point `current` at the previous release and restart.

## Build the iPhone and Android apps

The apps are built in the cloud with Expo's EAS service, so you don't need a Mac.

1. Create a free account at [expo.dev](https://expo.dev). You also need an **Apple Developer** account ($99 a year) and a **Google Play Console** account ($25, one-time).
2. In `app/eas.json`, replace `YOUR_SITE_DOMAIN` with your domain, so the apps point at `https://app.yourdomain.com` (API) and `https://yourdomain.com` (privacy, terms and safety links).
3. In `app/app.json`, change `ios.bundleIdentifier` and `android.package` from `com.perfectmatchup.app` to an ID you own, such as `com.yourcompany.perfectmatchup`. **You cannot change these after publishing.**
4. From the `app` folder:
   ```bash
   npm install
   npx eas-cli@latest login
   npx eas-cli@latest init          # links the project and fills in extra.eas.projectId (needed for push notifications)
   npx eas-cli@latest build --platform android --profile preview   # an installable test APK for your phone
   npx eas-cli@latest build --platform all --profile production    # store builds
   npx eas-cli@latest submit --platform ios
   npx eas-cli@latest submit --platform android
   ```
5. **Push notifications:**
   - **iOS:** EAS sets up the Apple push key during the first iOS build. Accept when it asks.
   - **Android:** create a Firebase project, then add its FCM credentials with `npx eas-cli@latest credentials`.

   Push notifications don't work in Expo Go. They need a development, preview or store build.

**For store review**, both stores require the following:
- **A privacy policy URL and terms of use.** These are `https://yourdomain.com/privacy` and `/terms`, and the app already links to them from sign-up and Profile. Fill in the highlighted details first.
- **Content moderation.** Built in: reporting, blocking, admin review and bans.
- **Account deletion inside the app.** Built in.
- **An 18+ age rating.** Set this in the store listing. The app also refuses sign-ups under 18.
- **Microphone and camera permissions** are explained in `app.json` (calls, photos and the verification selfie).
- **A demo account for the reviewers.** Create a real one on your live server and give its details in the review notes. The `@perfectmatch.test` seed accounts are for local testing only.

## Run it locally (for developers)

Requirements: Node 20 or newer, and PostgreSQL (`docker compose up db` works, or a local install).

```bash
# API
cd server
npm install
export DATABASE_URL=postgresql://USER:PASS@localhost:5432/perfectmatch
npx prisma db push          # create tables
npm run db:seed             # 12 demo profiles + demo@perfectmatch.test / demo12345
npm run dev                 # http://localhost:4000
npm run smoke               # end-to-end API checks (in another terminal)

# App
cd ../app
npm install
npx expo start              # press w for web, or scan the QR code with Expo Go

# Website
npx serve@14 -l 5050 site   # http://localhost:5050 (its buttons open the app on :8081)
```

For a local database without Docker, `npm run dev:db` (in `server/`) starts one on port 55432 with data kept in `server/.devdb`. `server/.env` already points at it.

`app/.env.development` points the app at `http://localhost:4000`. To test on a real phone, change it to your computer's network address (for example `http://192.168.1.20:4000`), and set `PUBLIC_URL` for the server to match so photos load.

Without SMTP settings, the API prints password-reset codes to its log instead of emailing them.

## How matching works

- **Discover** shows people who fit both sides' preferences: mode, gender, age range and distance. Blocked people, people you've already swiped on and banned accounts are excluded. Incognito users appear only to people they've liked. Results are ranked by compatibility, with boosted profiles and people who already like you moved higher.
- **Compatibility** follows the OkCupid method. For each question you both answered, each person scores the weight they gave it (1, 10 or 50) if the other's answer is one they accept. The match percentage is the geometric mean of both sides, discounted when few questions overlap.
- **A match** is created when two people like each other. It expires after 24 hours unless someone sends a message, and a comment on a like counts as the first message. Locations are stored to about 1 km and are never shown, and photos are stripped of GPS and other metadata on upload.

## Known limits

- One server handles everything. That is fine for thousands of active users. To grow beyond that:
  - move uploads to object storage (S3 or Cloudflare R2)
  - add Redis for Socket.IO across several API instances
  - move candidate filtering into SQL with PostGIS
- Verification is a selfie that an admin compares by eye. Automatic face matching would need a paid service (for example AWS Rekognition).
- No payments yet. Sparks, reveals and Boost are free with daily limits (see `server/src/config.js`). A subscription tier would use RevenueCat or the stores' in-app purchases.
- Calls need a development, preview or store build on phones (`react-native-webrtc` is not in Expo Go). On the web they work in any current browser. A call does not ring through a locked iPhone like a phone call (that needs CallKit and VoIP push); the caller sees "Ringing…" while the other person gets a push notification.
- The call relay (coturn) needs ports 3478 tcp and udp and 49160 to 49200 udp open. `deploy/setup-server.sh` opens them with ufw; if Contabo's firewall panel is on, open them there too.
- The schema is applied with `prisma db push` on startup, which refuses changes that would lose data. Before making destructive schema changes on a live app, switch to `prisma migrate`.

## Hero film

The home page opens with a 17-second film in `site/assets/hero/`: `date.webm`/`date.mp4` for wide screens, `date-tall.*` (3:4) for phones, plus poster images. It is cut from three Mixkit clips under the [Mixkit Stock Video Free License](https://mixkit.co/license/#videoFree) (commercial use allowed, no attribution required): 13763 "Couple on a date with coffee laughing happy", 51644 "A young couple having dinner and wine", 4661 "Couple walking hand in hand". The page labels it "Posed by models · Stock footage" so nobody mistakes the actors for members.

To use your own footage, replace those files and keep the scene timings in `site/home.js` (`CUTS`) in step with your edit.

## Memberships and payments

Three plans, defined in `server/src/plans.js` (the one place to change limits and prices):

| | Free | Plus | Black Ops |
|---|---|---|---|
| Price per 30 days | 0 | KES 999 / $9.99 | KES 6,499 / $50 |
| Likes a day | 50 | Unlimited | Unlimited |
| Sparks a day | 1 | 5 | 10 |
| See who likes you | 1 a day | Everyone | Everyone |
| Rewind, Incognito | | Yes | Yes |
| Boosts a month | | 1 | 4 |
| Discretion (blurred photos until matched, quiet notifications, verified only) | | | Yes |
| Matchmaker and introductions | | | Yes |

The server enforces every limit. When a member hits one, the API answers `402` with `upgrade: "plus"` or `"blackops"`, and the app shows one upgrade sheet.

**Paystack (M-Pesa and cards).** Set `PAYSTACK_SECRET_KEY` in `.env` (start with `sk_test_…`, then `sk_live_…` once Paystack activates your business). In the Paystack dashboard, set the webhook URL to `https://<DOMAIN>/api/billing/webhook`, and set your statement descriptor to something neutral for Black Ops members' privacy. Without a key, development uses a clearly labelled test checkout so the whole flow can be tried; in production, buying is switched off until a key is set.

- KES payments offer M-Pesa and card; USD offers card.
- Card payments save a reusable authorization and renew automatically (charged when under 12 hours remain; members can switch it off). M-Pesa payments do not renew; members get a push and an email 3 days before the end.
- Upgrading from Plus to Black Ops converts the unused Plus time into Black Ops time at its value.
- Every payment is confirmed with Paystack's verify API before anything is unlocked, whether it arrives through the return page, the app or the webhook.

**Black Ops** is by application. Members apply in the app (Profile, Membership, Black Ops). Admins (the matchmakers) review applications, see members' introductions this week, and send introductions in the app's Admin screen. Introductions are double opt-in and only between verified members; when both say yes, they are matched with no 24-hour clock.

## Website and app: who does what

- **Website (perfectmatchup.com)** is where people learn, compare and decide: the story, how it works, safety, FAQ, legal, and (soon) pricing and Black Ops. It never holds an account session.
- **App (app.perfectmatchup.com, and the iPhone and Android apps)** is where people date: sign-up, discovery, chats, membership.

How they hand off (see `app/src/lib/handoff.js` and the top of `site/site.js`):

- Website buttons carry an intent in `data-app`: empty or `create` opens the app on Create account, `signin` opens Sign in, and a path such as `/picks` opens that screen (after sign-up for visitors). The app reads `mode` and `next` from the address and goes to `next` once signed in. Only paths inside the app are accepted.
- When someone signs in on the web app, it sets a `pm_hint` cookie on the shared domain holding only their first name. The website reads it to say "Hi, Jordan" and turn "Join free" into "Open the app". It is a hint, not a login: sign-out deletes it, and the session itself stays in the app.
- The sign-in screen's logo and back arrow return to the website; the Profile tab links to Help, Safety, Privacy and Terms on the website.

## Website pages

The subpages (`/how-it-works`, `/vibe-check`, `/features`, `/safety`, `/faq`) are generated so they share the
home page's nav, footer and icons. Edit the page bodies in `site-src/pages/*.html`, or the nav/footer in
`site/index.html`, then run `python3 site-src/build.py`. A `<!-- from-home:story -->` line pulls that section
straight from the home page. Page styles live in `site/pages.css`, page behaviour in `site/pages.js`.

## Demo profile photos

The demo profiles on the website (`site/assets/people/`) and in the seeded app (`server/prisma/seed-photos/`) use
stock photos from Unsplash under the free Unsplash License, which allows commercial use without attribution.
The people are models; the names, ages, jobs and answers are fictional, and the site footer says so
("Demo profiles: photos posed by models"). Photographers and photo pages are listed in
`server/prisma/seed-photos/CREDITS.txt`. Run `npm run db:seed` in `server/` to load them into the app.
