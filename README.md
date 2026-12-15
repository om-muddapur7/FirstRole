# FirstRole

FirstRole lists fresher-friendly tech postings in India. Applications go to the link supplied by the employer's job board.

## Run the website in PowerShell

Use Node.js 22.13 or newer on the 22 or 24 LTS line. If you need Node.js, install it from [Node.js Downloads](https://nodejs.org/en/download) and reopen PowerShell. Run these commands from the original FirstRole folder, or replace the path with your checkout.

```powershell
Set-Location 'E:\Codex\2026-12-12\firstrole-build-prompt-paste-into-an\outputs\firstrole'
npm ci
npm run fetch:jobs
npm run dev
```

Open the local address printed by Vite, usually <http://localhost:5173/>. Choose **Browse jobs** in the navbar or on Home to open `/jobs`. Use the search box and combine filters, open a job, then use **Back to jobs** to check that your filters are still applied. Use the sun or moon button to switch themes. Press Ctrl+C in PowerShell to stop the server.

The date filter uses the employer's publication date when available and FirstRole's first-seen date otherwise. The production build includes a snapshot of the approved feed. Refresh the feed before building if you want the latest jobs.

```powershell
npm run build
npm run preview
```

## Profile and application queue

LinkedIn sign-in fills and saves blank name and email fields from the account. Import a PDF, DOCX, or TXT résumé up to 8 MB to save the file and autofill recognised details and links. The saved profile and résumé are available when you sign back into the same account in the same browser. Review imported details and click **Save profile** after making edits. Text extraction from scanned PDFs requires a text layer.

Open **Profile**, fill in your contact details and any optional information, and click **Save profile**. The profile is saved in this browser, so use a browser profile you control. Use **Delete profile** to remove it.

Back on the jobs page, select the checkboxes next to the roles you want and click **Review applications**. Sign in with a verified email to open employer forms, then copy your profile. If your browser opens only the first tab, open the remaining forms individually. Review the answers, attach your résumé where required and submit on each employer's website.

Submission through a supported ATS API requires employer authorization, application-question mapping and a server-side integration. [Greenhouse application submission](https://docs.greenhouse.io/job-board#submit-an-application) · [Lever Postings API](https://github.com/lever/postings-api)

### One-click application pilot

Reload the unpacked extension after updating it and refresh the FirstRole queue in desktop Chrome. Sign in and save your résumé, name and email on the profile page. Review the selected jobs before pressing **Submit applications**. This action sends the saved information to supported employers and attempts submission immediately. Keep the queue open while it runs.

The extension opens supported Greenhouse, Lever and Ashby listings in separate tabs. Complete outstanding questions or unsupported dropdowns on the employer page. Check the employer tab for any unconfirmed results. The extension stores a hashed application identifier and attempt status locally to prevent automatic repeat submissions. Applications made outside this flow may already exist.

### Manual Greenhouse autofill pilot

1. Open `chrome://extensions` in desktop Chrome, turn on **Developer mode**, and choose **Load unpacked**. Select the `extension` directory in the FirstRole checkout.
2. Start the updated FirstRole site, sign in, and save your profile. Select the jobs you want. In **Application queue → Greenhouse autofill pilot**, choose **Copy autofill profile**.
3. Open the **FirstRole Application Autofill** extension from Chrome’s Extensions menu, paste the copied profile, and choose **Load profile**.
4. Open a Greenhouse-hosted form from the queue. Click the extension and choose **Fill this application**. Review the filled fields, answer the employer’s questions, choose any missing dropdown values, and attach your résumé.
5. When the form is ready, check the review box in the extension and click **Submit this application**. Check the employer page for confirmation before moving to the next job.

The pilot fills blank contact fields and recognized education fields, including degree start and end years, branch, home location, school percentages, and CGPA where the labels match. It keeps the copied profile in Chrome’s extension storage for the browser session. Use **Clear profile** to remove it immediately.

## Refresh every day

The **Refresh jobs daily** workflow runs every day at 6:47 a.m. India time on the default branch. At 7:17 a.m. a backup checks the public feed and refreshes it if a successful deployment is still missing for that morning. The workflow restores the previous board cache, fetches listings, builds the website and uploads a three-day artifact of the public site assets. To test it after pushing, open **Actions → Refresh jobs daily → Run workflow** and confirm the run reports the source and public job counts.

For the published site to receive each refresh, connect a Cloudflare Pages project on the Free plan. Set the GitHub repository variable `CLOUDFLARE_PAGES_PROJECT` to its project name. Set repository secrets `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` using a token with Cloudflare Pages deployment access. Set the Pages production branch to the GitHub default branch. If the Pages project already builds on Git pushes, disable those automatic deployments so this workflow controls the refresh. Add the optional Supabase build variables to GitHub if you are using live sign-in.

One scheduled build per day is within the Cloudflare Pages Free quota of 500 builds per month. Standard GitHub-hosted runners are free for public repositories. GitHub may delay scheduled runs. [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/) · [GitHub Actions billing](https://docs.github.com/en/actions/concepts/billing-and-usage) · [GitHub scheduling behavior](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

## Enable sign-in

Browsing is open to visitors. FirstRole verifies a Supabase session and confirmed email before releasing employer application links. The public jobs feed contains the listings and their details. On Cloudflare Pages the application endpoint runs as a Pages Function, which uses Workers Free request quota. [Cloudflare Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/)

1. Create a project on the [Supabase Free plan](https://supabase.com/pricing). Open the project's **Connect** dialog and copy the Project URL and publishable key.
2. In **Authentication → URL Configuration**, set the Site URL to your deployed site. Add its exact `/login` and `/reset-password` URLs. For local testing, also add `http://localhost:5173/login` and `http://localhost:5173/reset-password`. Use the port Vite actually prints.
3. From the FirstRole folder, run `Copy-Item .env.example .env.local`. Enter the two values and restart Vite. Keep secret keys and SMTP credentials in the provider dashboards.
4. For live deployment via GitHub Actions, open **Settings → Secrets and variables → Actions → Variables** in the repository. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Open **Actions → Refresh jobs daily → Run workflow** after setting them. Both variables are read during the build.
5. Open `/login` and choose **Create an account** to register with email and password, or use an existing account. Leave **Confirm email** enabled. For a test using the built-in sender, use your Supabase team email and open the link in the same browser. Users who originally signed in with an email link can set a password from the account menu. The navbar avatar opens the account page.

The built-in mail sender supports team addresses only and sends two emails per hour. Configure custom SMTP for public account confirmations, sign-in links, and password resets. Supabase includes custom SMTP on the Free plan. The mail provider has its own limits and pricing. [Supabase password auth](https://supabase.com/docs/guides/auth/passwords) · [Supabase email delivery limits](https://supabase.com/docs/guides/auth/auth-smtp)

For Google and LinkedIn, copy the callback URL shown in **Authentication → Sign In / Providers**. It uses the form `https://<project-ref>.supabase.co/auth/v1/callback`.

- **Google**. Set up Google Auth Platform for an external audience and make a Web application client. Register the FirstRole site origin and the Supabase callback URL in the client settings. In Supabase, enable Google and enter the client ID and secret. Publish the Google app when it is ready for public use. [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
- **Google account chooser**. Set `VITE_GOOGLE_CLIENT_ID` to the same public Web application client ID in `.env.local` and the repository Actions variables, then rebuild. Google Identity Services will open the chooser from the FirstRole site and send the Google credential to Supabase. For local testing, add your local origin (for example `http://localhost:5173`) to the client's **Authorized JavaScript origins**. The existing redirect takes over if Google Identity Services fails to load. [Google Identity Services button setup](https://developers.google.com/identity/gsi/web/guides/display-button)
- **LinkedIn**. Create a LinkedIn Developer app with a LinkedIn Page and app logo. Request the **Sign In with LinkedIn using OpenID Connect** product, then register the Supabase callback URL in the app's Auth settings. In Supabase, enable **LinkedIn (OIDC)** and enter the client ID and secret. [Supabase LinkedIn setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-linkedin)

Enter OAuth client secrets directly in Supabase. Once the login page is deployed, turning on a provider in Supabase makes its button usable without rebuilding FirstRole.

## Test and inspect the fetcher

Run these from the same folder. The tests run offline. Verification and fetching use your internet connection.

```powershell
npm test
npm run verify:boards
npm run fetch:jobs
```

The verification command prints the public posting count for each configured employer. The fetch command prints counts for the approved feed and the review queue. Totals change as employers open or close roles. A full refresh can take several minutes because requests run one at a time. Open the output in Notepad or preview a compact list from PowerShell.

```powershell
$feed = Get-Content .\data\jobs.json -Raw | ConvertFrom-Json
$feed.updatedAt
$feed.jobs | Select-Object company, title, remote, filterReason | Format-Table -Wrap
notepad .\data\review.json
```

Check a public listing's `applyUrl` against the employer's posting and compare its location and experience to `filterReason`. An empty public feed is valid when current listings fail the filters. When a board fails, its cached listings keep their previous `lastSeen` date. The tests simulate board failures and successfully fetched empty boards so you can check those cases offline.

## Files

| File | Purpose |
| --- | --- |
| `companies.json` | Names, ATS platforms and verified board IDs |
| `scripts/boards.js` | Public endpoint requests and normalization for Greenhouse, Lever and Ashby |
| `scripts/career-feeds.js` | Public Amazon Jobs, SmartRecruiters, Workable and Recruitee feeds and Accenture careers pages |
| `scripts/filter.js` | India eligibility, experience, category and skills rules |
| `scripts/fetch-jobs.js` | Sequential refresh, deduplication, caching and JSON output |
| `test/` | Filter examples and simulated feed responses |
| `src/` | React job board, filters, details and theme |
| `vite.config.ts` | Local server and production build using the approved feed |
| `data/jobs.json` | Generated approved listings and the most recent refresh timestamp |
| `data/review.json` | Ambiguous listings with a review reason |
| `data/board-cache.json` | Last successful results per board for the next run |

The fetcher waits at least one second between requests. Run one fetch at a time. If every board fails, the command exits with an error and leaves existing output in place. Removing a board from `companies.json` removes its listings on the next successful refresh. To add a board, enter the exact ID from the employer's careers link and verify it before fetching. Keep the review queue and cache outside the future site's published directory.

`firstSeen` and `lastSeen` are FirstRole observation dates. `publishedAt` is the employer's publication date when provided. Skills are keyword matches from the posting. An experience range qualifies when its lower bound is zero or one year. For example, a 0–2 year range admits someone with no experience. Hybrid jobs use `remote: false`. Review entries cover uncertain eligibility, including bare “Remote” or “APAC” locations and roles without a documented entry requirement.

## Cost and source docs

Phase 1 runs locally and uses public read endpoints without a subscription, account credentials or payment details. The one-second interval is FirstRole's own request limit. GitHub documents free Actions usage on standard GitHub-hosted runners for public repositories. Scheduling belongs to Phase 3.

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- [Lever Postings API](https://github.com/lever/postings-api)
- [Ashby Job Postings API](https://developers.ashbyhq.com/docs/public-job-posting-api)
- [Amazon India job search](https://www.amazon.jobs/en/search?country=IND)
- [Accenture India careers](https://www.accenture.com/in-en/careers/jobsearch)
- [SmartRecruiters Posting API](https://developers.smartrecruiters.com/docs/posting-api)
- [Workable published-jobs feed](https://help.workable.com/hc/en-us/articles/115012771647-Using-the-Workable-API-to-create-a-careers-page)
- [Recruitee published offers](https://docs.recruitee.com/reference/offers)
- [GitHub Actions billing and usage](https://docs.github.com/en/actions/concepts/billing-and-usage)
