# ShieldRoles

Public cybersecurity job discovery for India. The app runs as a dependency-free Cloudflare Worker with D1 for feed snapshots. Its UI is server-rendered and supports guest saves in browser storage and optional Google sign-in for cross-device tracker sync on independent hosting.

## Start locally

Use Node.js 22.20 or newer. Run these commands in the project directory.

```powershell
npm.cmd run build
npm.cmd start
```

Open http://127.0.0.1:4173/ in your browser. If an older server is already running, restart it to load the new code and keep the same guest storage. On Windows, double-click `Start ShieldRoles.cmd` for a separate instance on http://127.0.0.1:4175/ that uses the same jobs database and separate guest saves. No packages, database service or login are needed for the local preview. The development server binds only to loopback. It creates a local SQLite file and uses the same feed-cache SQL as the hosted app.

```powershell
npm.cmd test
```

## Data and coverage

The 22 December 2026 snapshot has 184 employer links. Public APIs supplied 170 of them, with 145 publication dates. Other links stay marked **Indexed link** until confirmed. The board sorts published roles newest first, followed by undated roles. Search crawl dates and update timestamps never become original publish dates. Feed confirmation means the posting appeared in a source feed during the previous 48 hours. Employers can close jobs at any time.

The 98 entries in `data/sources.json` include 69 employer API boards, 16 referral sources, five multi-company search services and eight external boards with optional publisher imports. Four search services run without a key. Job-board results are fetched at runtime and omitted from the packaged snapshot, RSS and sitemap. Newer successful employer queries replace older snapshots. An employer API can report zero eligible jobs. Manual references need periodic review.

The platform adapters cover the following services.

- Greenhouse Job Board API
- Lever Postings API
- Ashby public job posting API
- SmartRecruiters posting API, with an optional authorized API key
- [Himalayas](https://himalayas.app/api) for remote roles that explicitly include India
- [Indeed India](https://www.searchapi.io/docs/indeed-jobs-api) and [Naukri.com](https://www.searchapi.io/docs/naukri-jobs-api) through SearchApi with a server key
- [Remotive](https://remotive.com/remote-jobs/api) for remote security positions that name India or explicitly allow worldwide applicants. The public feed is delayed by 24 hours.
- [Jobicy](https://jobicy.com/jobs-rss-feed) for remote postings that explicitly list India
- [JobsForce India](https://jobsforceindia.com/developers) for India search, preserving agency confidentiality
- [Jooble India](https://in.jooble.org/api/about) with an India-specific API key
- Workday, Oracle Recruiting and direct employer career links discovered from public search

Each fetch is a read-only HTTPS request to a fixed provider endpoint, with timeouts, response-size limits and no automatic redirects. Jobs are classified from title and available source text, restricted to India, linked to the employer or the job board required by the provider, and deduplicated by provider posting identity. Greenhouse's list response exposes the employer's `absolute_url` and, where available, `first_published`. Bounded detail requests retrieve omitted publication dates and qualifications. Verified employer-specific paths are preserved for Okta, Rubrik and IMC Trading. Available source dates are retained with their date type. Feed failures preserve the previous successful snapshot and its original check time.

For a matching job, the employer posting takes precedence. Public job-board results retain the original supplied link and show the provider. Cached board results disappear at the provider's expiry time or after 24 hours without a successful refresh, whichever comes first. JobsForce India has a three-hour cache limit. Queries and pages are bounded. No single API covers every hiring site. [HiringCafe's terms](https://hiringcafe.com/terms-and-conditions) restrict republication, so enabling that source would require permission and a supported feed.

Employer API references

- https://docs.greenhouse.io/job-board.html
- https://github.com/lever/postings-api
- https://developers.ashbyhq.com/docs/public-job-posting-api
- https://developers.smartrecruiters.com/docs/posting-api

The site's Sources page links each configured employer to its original public API or careers site. For example, Okta's list endpoint is https://boards-api.greenhouse.io/v1/boards/okta/jobs?content=false and its individual-role endpoint is https://boards-api.greenhouse.io/v1/boards/okta/jobs/8505874. The original posting URL returned by that detail response is https://www.okta.com/company/careers/job-listing/?gh_jid=8505874.

Before enabling each production source, verify the identifier, data format, source-specific terms, robots directives where applicable, employer opt-out handling and permitted request rates. Public access to a job posting does not necessarily grant unrestricted syndication rights. No logged-in CyberPull data is copied into this project.

### Indeed India, Naukri.com and Himalayas

The **Sources** page shows the provider, number of indexed jobs, last successful check and current status of each board. A missing key leaves a link to search the board directly. No credentials are needed to view imported jobs.

**Himalayas** uses its [public API](https://himalayas.app/api). The server searches every two hours for remote security jobs open to applicants in India, checks time zone restrictions and follows up to eight pages. It treats `pubDate` as the last update. Each result retains its credited application link. For higher limits, set `HIMALAYAS_API_KEY` to an optional free key.

**Indeed India and Naukri.com** use SearchApi, a third-party provider. [Create a SearchApi account](https://www.searchapi.io/users/sign_up) and check your plan, [provider terms](https://www.searchapi.io/legal/terms) and rights to display jobs from each board. One key enables both searches by default. The server makes one query per enabled board every 12 hours at most, up to four searches daily for both on one database. It requests one results page for `cyber security` per board. Indeed uses the Indian site. Naukri requests the past month, newest first. Dates reported by a board are labeled separately from employer publication dates.

To configure this locally, run the following from the project folder.

```powershell
if (-not (Test-Path -LiteralPath .env)) { Copy-Item -LiteralPath .env.example -Destination .env }
```

Edit `.env` locally and set `SEARCHAPI_KEY`. Use `SEARCHAPI_PUBLISHERS=indeed,naukri` or remove any provider you want to skip. Only enable boards you are authorized to use. The local server reads these settings once on startup and process environment variables take precedence. Restart any running local server after changes. Keep keys out of Git, client code and chat.

```powershell
npm.cmd run refresh:boards
```

This checks only due feeds among these three and prints their status. A repeated run respects existing check intervals. Provider failures keep previously verified jobs until expiry. Review `/sources` after the check.

For Cloudflare, add the keys separately to the deployed Worker with `npx.cmd wrangler secret put SEARCHAPI_KEY` and, optionally, `npx.cmd wrangler secret put HIMALAYAS_API_KEY`. Set `SEARCHAPI_PUBLISHERS` as a Worker variable if needed. The local `.env` file stays on your machine.

### Major job sites

The **YC-backed** filter uses verified employer affiliations and direct company postings. It is independent of the Y Combinator job feed. The Sources page and the bottom of the filter sidebar link to LinkedIn Jobs, Indeed India, Naukri, Wellfound, Y Combinator, Instahyre, HiringCafe and FlexJobs. These external shortcuts never inflate job counts. A publisher with no matching results will have zero listings.

For optional licensed discovery, use [JSearch](https://www.openwebninja.com/api/jsearch/docs). Its [terms](https://www.openwebninja.com/terms) leave third-party rights with their owners. Verify publication rights for each source first, including [Wellfound](https://wellfound.com/terms), [Y Combinator](https://www.ycombinator.com/legal) and [HiringCafe](https://hiringcafe.com/terms-and-conditions). Put the key in the Worker secret `JSEARCH_API_KEY` and configure `JSEARCH_PUBLISHERS` with only the comma-separated publisher codes you are authorized to use. The codes are `linkedin`, `indeed`, `naukri`, `wellfound`, `yc`, `instahyre`, `hiringcafe` and `flexjobs`. Both settings default to empty. SearchApi takes precedence for any publisher enabled in both integrations. A failed request never triggers a second paid provider. To turn off imports and hide cached listings for a board, disable it in both integrations.

JSearch gets one targeted India query per enabled publisher every 12 hours, up to ten results per request. The provider can omit sources or return unrelated destinations. Only matching publisher domains and job-detail paths are retained after role and location checks. A JSearch key does not guarantee coverage or redistribution rights. These connectors have fixture tests and still need verification against a licensed response before going live.

### Refreshing

Opening or reloading `/` or `/jobs` displays the current database immediately. With JavaScript enabled the page requests a new check, follows batches of up to four feeds and updates the results on the same page. The **Refresh jobs** button repeats the check. Sorting, search, applied filters, page and tracker state are preserved. The timestamp is the latest successful feed check in India time, which can differ from the time a job was published.

Reloads share one database lease. Successful employer feeds can be rechecked after 60 seconds. Remotive is checked at most every six hours. Licensed publisher queries have a twelve-hour interval. Other aggregators and failed employer feeds keep a two-hour interval. Each batch uses the server's fixed registry. The same-origin `POST /api/jobs/refresh` needs no login and never receives a refresh secret. It returns counts only. A failed source preserves its last available results subject to the search-board expiry rules. Without network access the page can still read the latest local database.

`npm.cmd run refresh` works through all currently due local feeds in groups of four. The local server does this on startup and every five minutes while running. Restart it after code changes. Guest saves belong to the exact browser origin, including the port. Set `SHIELDROLES_OFFLINE=1` before starting the local server to use the saved snapshot without refreshing. The unattended scheduler checks sources at two-hour intervals in batches of up to four.

For unattended refresh, the Worker exposes a scheduled handler and an authenticated `POST /internal/refresh`. The included GitHub Actions workflow invokes that endpoint every five minutes after configuring repository variable `SHIELDROLES_REFRESH_URL` (the full deployed HTTPS endpoint) and secret `SHIELDROLES_REFRESH_SECRET` (matching the Worker runtime secret). An unset refresh secret disables the endpoint. Prefer one scheduler. The Cloudflare cron in the example is sufficient for a Worker deployment. At four sources per five minutes, a first full pass over 73 enabled feeds takes roughly 95 minutes if each run completes before the next trigger.

The optional `npm.cmd run discover` command uses Brave Search API, if a suitable API plan and the environment variable `BRAVE_SEARCH_API_KEY` are supplied. It searches across the public web using relevant India cybersecurity job queries, and saves candidate links in an ignored local review file. Confirm their employer, location, terms, and status before adding them to the published source registry or seed. Search results are never treated as live employer-feed confirmations.

## Pages and functionality

- Responsive skyline illustration, compact listing cards, publication status, mobile filters and a quick filter for verified YC-backed employers
- Public index with search, city, experience, specialisation, work mode, platform, company, publish-date and certification filters
- Job titles that open the employer posting or an attributed source-board link, separate job-detail and company pages, and pagination
- Recent feed-check indicators, possible stale-posting flags for known dates over 60 days, and possible repost flags when repeated observations show a changed publish date
- Application tracker with saved, applied, interview, offer and closed stages, guest storage, optional sync, export and clear controls
- Hiring insights, aggregate JSON and CSV, RSS, sitemap and source status
- Privacy page, responsive design and keyboard-accessible controls

## Hosting

### Cloudflare deployment

Use GitHub for source control, Cloudflare Workers for the website and API, and D1 for feed snapshots and optional tracker sync. The deployment uses a five-minute Cron Trigger. No GitHub Actions secrets are needed for this schedule.

From the repository root, run the following command using Node.js 22.20 or newer and npm.

```powershell
npm.cmd run deploy
```

1. The command rebuilds the Worker, runs the tests and invokes Wrangler 4.177.0 via npm. On the first interactive run, sign in to Cloudflare in the browser. Use the account where the `shieldroles-india` Worker should live.
2. When `wrangler.toml` is absent, the command looks for a D1 database named `shieldroles` and creates it if missing. It writes the binding `DB` to an ignored local `wrangler.toml`. To use a different existing database, copy `wrangler.example.toml` to `wrangler.toml` and set its database name and ID before running the command.
3. The command checks the bundle using a dry run, applies [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) and deploys the Worker. Check the URL printed by Wrangler. On a new Cloudflare account, register a `workers.dev` subdomain if prompted.
4. Visit `/sources`, `/api/stats` and `/tracker` on the deployed site. Confirm the source check times advance and guest saves survive a reload. The public board works without Google credentials. Local job caches, environment files and account data stay on your machine.
5. For wider search, request an India key from [Jooble](https://in.jooble.org/api/about) and run `npx.cmd wrangler secret put JOOBLE_IN_API_KEY`. Each refresh makes six searches, at most 72 per day on one database at the two-hour interval. Avoid using the same quota for multiple deployments. Add `SMARTRECRUITERS_API_KEY` only if authorized. Keep secrets out of Git, client-side code, screenshots and chat.

### Optional tracker sync on Cloudflare

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure branding, audience and consent. Create a Web application client. Set the exact authorized redirect URI to `https://YOUR_DOMAIN/auth/google/callback`. Use the same origin everywhere. See [Google's OpenID Connect documentation](https://developers.google.com/identity/openid-connect/openid-connect).
2. Set `APP_ORIGIN` to `https://YOUR_DOMAIN` without a trailing slash in the Worker's variables. Add both credentials as secrets using `npx.cmd wrangler secret put GOOGLE_CLIENT_ID` and `npx.cmd wrangler secret put GOOGLE_CLIENT_SECRET`. The Google button appears only when the origin, both credentials and DB are available.
3. For local testing, register `http://127.0.0.1:4173/auth/google/callback` separately and use matching process environment variables. The local server also accepts values from the ignored `.env` file. A sample file is supplied in `.env.example`.
4. Verify guest save and export, Google sign-in, optional import, sync in another browser, clearing records and sign-out on the published domain. Guest saves stay on the original browser. Copying them preserves existing account stages. A sign-out restores the guest tracker. Stale writes are rejected to avoid overwriting a newer edit. Sign-in is never required to search or open a listing.

The release archive contains the generated Worker and migrations. Local SQLite snapshots, tracker records, provider secrets and Google credentials stay out of the archive.

See [SECURITY.md](SECURITY.md) for the completed verification, remaining production checks and operational limitations.
