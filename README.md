# FirstRole

FirstRole lists fresher-friendly tech postings in India. Applications go to the link supplied by the employer's job board.

## Run the website in PowerShell

Use Node.js 22.12 or newer on the 22 or 24 LTS line. If you need Node.js, install it from [Node.js Downloads](https://nodejs.org/en/download) and reopen PowerShell. Run these commands from the original FirstRole folder, or replace the path with your checkout.

```powershell
Set-Location 'E:\Codex\2026-12-12\firstrole-build-prompt-paste-into-an\outputs\firstrole'
npm ci
npm run fetch:jobs
npm run dev
```

Open the local address printed by Vite, usually <http://localhost:5173/>. Use the search box and combine filters, open a job, then use **Back to jobs** to check that your filters are still applied. Use the sun or moon button to switch themes. Press Ctrl+C in PowerShell to stop the server.

The date filter uses the employer's publication date when available and FirstRole's first-seen date otherwise. The production build includes a snapshot of the approved feed. Refresh the feed before building if you want the latest jobs.

```powershell
npm run build
npm run preview
```

## Enable email sign-in

Browsing and applying work for visitors. The `/login` page supports email sign-in links and sign-out once a Supabase project is connected. The app uses Supabase for authentication.

1. Create a project on the [Supabase Free plan](https://supabase.com/pricing). Open the project's **Connect** dialog and copy the Project URL and publishable key.
2. In **Authentication → URL Configuration**, set the Site URL to `http://localhost:5173` for local development and add `http://localhost:5173/login` to Redirect URLs. Use the port Vite actually prints. When you deploy, update the Site URL and add the exact deployed `/login` address.
3. From the FirstRole folder, run `Copy-Item .env.example .env.local`. Enter the two values and restart Vite. For deployment, set those same variables in the build environment. Keep secret keys and SMTP credentials in the provider dashboards.
4. Open `http://localhost:5173/login`. Enter the email address associated with your Supabase project team and open the link in the same browser that requested it. Check that the account page offers **Sign out**.

The built-in mail sender supports team addresses only and sends two emails per hour. To support students outside your Supabase team, connect a custom SMTP sender in Supabase. The integration is available on the Free plan and the SMTP provider has its own terms and pricing. The pricing page lists the planned Pro offers without payment or checkout links. [Supabase magic links](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Supabase email delivery limits](https://supabase.com/docs/guides/auth/auth-smtp)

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
