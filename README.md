# FirstRole

### Find your first tech role in India

Browse internships and entry-level tech roles, save the details you use on applications, and apply through employer-hosted forms.

[Live site](https://firstrole-om-muddapur7.pages.dev) · [Report a bug](https://github.com/om-muddapur7/FirstRole/issues) · [Request a feature](https://github.com/om-muddapur7/FirstRole/issues) · [Portfolio](https://om-portfolio-plum.vercel.app)

---

## 📖 Overview

FirstRole is a job board for students and freshers looking for tech roles in India. It refreshes listings from public employer sources and explains why each published role qualifies. Browse without an account, then sign in to open the employer’s application form or use the application queue.

## ✨ Features

- **Find relevant roles.** Search by role, employer, or skill and filter by category, location, work mode, and date.
- **Reuse your profile.** Import a PDF, DOCX, or TXT résumé and review the extracted contact, education, experience, certification, and skill details. The profile and résumé are stored in the same browser. LinkedIn sign-in can fill blank name and email fields.
- **Queue applications.** Select roles to apply for and open their employer forms from one place.
- **Try one-click applications.** The unpacked Chrome extension attempts autofill and submission on supported Greenhouse, Lever, and Ashby forms. It pauses for required answers it cannot fill. Check the employer tab when confirmation is unavailable. This flow has been tested on simulated forms and live submission coverage is unverified.

## 🛠️ Tech stack

| Layer | Tools |
| --- | --- |
| Website | React, TypeScript, Vite, Tailwind CSS |
| Authentication | Supabase Auth with email, Google, and LinkedIn setup |
| Résumé import | PDF.js, Mammoth, IndexedDB |
| Job refresh | Node.js, public employer feeds, GitHub Actions |
| Hosting | Cloudflare Pages and a protected application-links endpoint |
| Application pilot | Chrome extension using Manifest V3 |

## 🏗️ How it works

1. The fetcher reads configured employer boards, normalizes listings, and deduplicates them. It keeps the last successful results when a source fails.
2. The filter checks India eligibility and entry-level experience. Ambiguous listings go into a review file.
3. The site serves the approved feed and verifies a signed-in session and confirmed email before returning employer application links.
4. When you start the extension flow, it uses your saved profile and résumé on supported employer forms. It records confirmed and unverified outcomes separately.

## 🚀 Run locally

Use Node.js 22.13+ on the 22 LTS line or Node.js 24 LTS.

```powershell
git clone https://github.com/om-muddapur7/FirstRole.git
Set-Location FirstRole
npm ci
npm run fetch:jobs
npm run dev
```

Open the URL printed by Vite, typically `http://localhost:5173/`. To check the build and run the offline test suite:

```powershell
npm test
npm run build
```

### Sign-in configuration

Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. In Supabase, set the site URL and allow the exact deployed and local `/login` and `/reset-password` redirects. Enable email confirmation. Configure SMTP for public email delivery. [Supabase password authentication](https://supabase.com/docs/guides/auth/passwords)

For Google and LinkedIn, configure the provider in Supabase and register the callback URL it supplies. Set the optional public `VITE_GOOGLE_CLIENT_ID` and authorize your website origins to use the Google account chooser. [Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [LinkedIn setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-linkedin)

### Chrome extension pilot

1. In desktop Chrome, open `chrome://extensions`, enable **Developer mode**, and use **Load unpacked** to select the `extension/` folder.
2. Sign in to FirstRole, save your name, email and résumé, then queue the jobs you want to apply for.
3. Review the selected jobs and click **Submit applications** from the queue. This attempts real submissions and opens the progress page. Keep that page open while the extension works.
4. Enter missing answers on the progress page and click **Save answers and retry ready jobs**. Shared details such as your phone number update your profile. Employer-specific answers can be edited or removed under **Profile → Saved application answers**. Check the employer tabs for forms that still need manual review.
5. For manual Greenhouse autofill, use **Copy autofill profile** in the queue, load it in the extension popup, and open the employer form.

## ☁️ Deployment

The **Refresh jobs daily** workflow refreshes the feed, tests and builds the site, and deploys to Cloudflare Pages when configured. Run it manually from GitHub Actions after updating deployment settings.

- Set the repository variable `CLOUDFLARE_PAGES_PROJECT` and secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
- Set the Supabase public build variables in GitHub Actions. Add `VITE_GOOGLE_CLIENT_ID` if you use the Google chooser.

## 📂 Project structure

| Path | Purpose |
| --- | --- |
| `src/` | Job board, auth, profile editor, résumé import, and application queue |
| `scripts/` | Public feed ingestion, filtering, deduplication, and caching |
| `companies.json` | Employer boards and public source IDs |
| `server/` | Verified-session endpoint for employer application links |
| `extension/` | Chrome form autofill and submission pilot |
| `data/` | Generated approved feed, review queue, and board cache |
| `test/` | Offline tests |

To check a board before refreshing, run `npm run verify:boards`. Listing counts depend on employer availability and eligibility. Read `filterReason` in `data/jobs.json` to see why a listing passed.

## 👤 Author

[Om Muddapur](https://github.com/om-muddapur7) · [Portfolio](https://om-portfolio-plum.vercel.app)
