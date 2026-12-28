# Security verification

The local review covers ShieldRoles source code, the generated Worker, local SQLite and HTTP responses. Automated tests use simulated provider and Google responses. Browser checks on 21 December 2026 supplied employer API observations and confirmed that the public Himalayas, JobsForce India and Jobicy endpoints responded. The local Node.js environment has limited outbound access. Remotive returned no matching roles during the public feed check. Real Google login, Jooble access, live SearchApi and JSearch responses, hosted secrets and deployment remain unverified. The Indeed India and Naukri.com adapters use a server-side SearchApi key. They send the credential in the Authorization header only to SearchApi. A key enables both by default. The publisher list can be narrowed. JSearch queries are disabled unless a key and authorized publisher codes are configured. The Himalayas public API supports an optional, separate server key. All three feeds have automated tests using simulated data for geography, job type, link handling, refresh and display. The 27 December local run had no SearchApi credentials and could not reach Himalayas. Recheck each feed with network access and valid credentials before release. No API credentials belong in URLs, browser assets or the repository.

## Local automated verification

Run `npm.cmd test`. The suite checks data normalization, provider endpoint restrictions, experience and certification classification, dates, source link validation, failing feeds, filters, all job and company pages, HTTP method and URL size limits, security headers, HTML encoding, refresh authentication, CSV encoding, durable cache reuse and concurrency leases. Tracker tests cover guest storage, optional copying, server-side Google exchange with simulated responses, expiring sessions, record limits, session isolation, version conflicts and logout.

## OWASP Top 10:2025 mapping

| Category | Implemented controls | Verification and remaining work |
|---|---|---|
| A01 Broken Access Control | Anonymous read-only job pages, bearer authentication on the scheduler, same-origin browser refresh with fixed sources and per-source cooldowns, per-account tracker queries and separate browser guest storage | Refresh authorization and HTTP methods tested. Confirm platform audience and hosted route behavior. |
| A02 Security Misconfiguration | Restrictive CSP, frame protection, HSTS, MIME sniff protection, permissions policy, same-origin resource policies | Local response headers tested. Verify headers after hosting and configure TLS, WAF and public request limits at the edge. |
| A03 Software Supply Chain Failures | No application runtime packages, generated single-module build, no remote JS, source and build configuration checked into the project | Build and tests pass. Monitor Node.js, SQLite, hosting and GitHub infrastructure security advisories. Verify deployed artifact provenance. |
| A04 Cryptographic Failures | HTTPS-only source links and fetches, runtime secret, digest-based secret comparison | Refresh credential behavior tested. Verify deployed TLS and secret configuration. |
| A05 Injection | Escaped server-rendered values, browser text-node rendering, parameterized SQLite/D1 statements, CSV formula-prefix protection | Local output encoding, CSV handling and data-cache cases tested. Independently review any future input or integration. |
| A06 Insecure Design | Minimal data collection, bounded fetches, fixed provider registry, timeouts, account-free board, durable refresh lease | Functional tests pass. Complete abuse-case and capacity testing before broad traffic. |
| A07 Authentication Failures | Optional Google authorization code flow with PKCE, state and short-lived login cookies. Opaque sessions use HttpOnly, SameSite and production Secure cookies. Writes require matching origin and a session-specific tag | Missing, incorrect and valid refresh credentials tested. Verify Google consent, callback configuration and session expiry on the deployed origin. Rotate credentials and verify scheduler authorization. |
| A08 Software or Data Integrity Failures | Fixed HTTPS API destinations, no automatic redirect, allowlisted employer links, normalized fields, failure-safe snapshots | Adapter fixtures, link policy and stored snapshot behavior tested. Verify live payload formats and source authorization. |
| A09 Security Logging and Alerting Failures | Generic client errors, feed state and fixed-format operational logs without credential values | Local errors/status reviewed. Configure hosted monitoring, alert delivery, retention and incident response. |
| A10 Mishandling of Exceptional Conditions | Controlled method/error responses, input length limit, response bounds, deadlines, limited pagination and cache preservation | Error cases and storage lease covered. Exercise production resource limits, timeout recovery, database backup and restore. |

OWASP ASVS 5.0 informed the selection of application security controls. This is a scoped engineering verification, not a completed independent ASVS assessment or certification. OWASP API security requirements also apply to public API resource consumption, refresh authentication, configuration and safe consumption of upstream APIs. Production rate limiting and hosting configurations require deployment-specific verification.

Official references:

- https://owasp.org/Top10/2025/
- https://owasp.org/www-project-application-security-verification-standard/
- https://owasp.org/www-project-api-security/

## Production readiness

Before announcing a public launch, confirm the deployment, production TLS, header preservation, D1 migrations, refresh scheduler, current employer source permissions, live feed correctness, resource and traffic limits, incident monitoring, and response/backup procedures. Conduct an authorized independent security assessment of the deployed application. Guest tracking stays on the browser. Google sync stores a pseudonymous account identifier, saved job metadata, stages and hashed session identifiers in D1. Session cookies expire in 30 days and expired sessions are purged on subsequent sign-ins. Clearing removes the saved payload and retains the empty account row. Review retention, deletion, backup policy, contact information and applicable privacy obligations before enabling public sign-in. Filter callback parameters, authorization headers, cookies and Jooble API paths out of operational logs. Set rate limits on login, callback, tracker writes and the public /api/jobs/refresh route. The public refresh action accepts a bounded start time and uses a shared lease across browsers. There is no provider URL or credential in the browser request.

No application can be guaranteed vulnerability-free, and a passing local test suite does not establish compliance with every OWASP or other security verification requirement.
