# Analytics verification — November 8, 2026

The inspected production deployment was `dpl_DXb2U1FDqq4ghazReKxH7YhzdiEa`,
from `c9de04c0741d78033cb0c23c66de99aad0911434` on
`feat/editorial-20261104`. Source changes in this follow-up are **not deployed**.
Automatic Vercel builds and GitHub Actions remain disabled.

## Observed problems and source corrections

A real browser capture retained the `meta-pixel` inline script. Its configured
pixel ID ended with a newline inside a single-quoted JavaScript literal.
Compiling that actual script reproduced its syntax error. Public IDs are now
trimmed and validated, and inline IDs use JSON string serialization. Invalid
configuration omits the corresponding tag. The existing optional GA4 setting
remains `NEXT_PUBLIC_GA4_MEASUREMENT_ID`.

One normal Safari visit used `utm_source=codex_qa` and
`utm_campaign=qa_home_native_20261108`, followed by one trusted Pricing-link
click. Native PostHog project 284944 returned:

| Event and path | Received |
| --- | ---: |
| `$pageview` `/` | 2 |
| `$pageview` `/pricing` | 1 |
| `$autocapture` `/` | 1 |

Every returned event failed the production source-exclusion predicate as
intended. No purchase, signup or completed processing task was performed.
The SDK's automatic initial pageview and AnalyticsProvider's manual route
pageview were both enabled. Automatic pageview capture is now disabled;
AnalyticsProvider retains ownership of the initial view and route changes.
Manual views now carry absolute URLs, explicit paths and
`measurement_definition=blanklogo.pageview.v2`.

The earlier headless WebKit canary received feature flags but emitted no
pageviews, even after 12 seconds and a page-leave. The normal Safari native
receipt resolves ingestion for that labeled visit; it does not establish the
cause of the headless difference. The Meta Pixel error did not prevent the
observed normal Safari PostHog delivery.

## Measurement boundaries and remaining checks

Do not describe a raw view-count drop after this correction as a traffic loss.
The old initial-load count was duplicated. Keep the new definition separate
and collect complete 7- and 28-day windows before comparing like definitions.
Counts are not unique people, and a link click is not a backend conversion.

The live production environment still references
`cwnayaqzslaukjlwkzlo.supabase.co`. Its native backend read failed DNS lookup.
The connected Supabase plugin exposes the shared ACTP project rather than this
legacy project. This is missing backend evidence, not zero jobs, signups or
purchases. No database was recreated, migrated, resumed or substituted.

Google's native reporting sign-in reached its iPhone Gmail verification prompt
after the saved credential was submitted once. Until that challenge and the
final property identity are verified, no Google traffic, indexation or ranking
result is established. The separate protected Google-token and Windsor-plan
blockers remain preserved in Authority OS's private verification records.

Private before-change scripts, browser observations, native query responses,
deployment metadata and environment-host checks are under
`~/Library/Application Support/AuthorityOS/verification-20261108-2000Z/`.
Do not commit credentials or raw customer records.

## Validation

```sh
node --experimental-strip-types --test tests/analytics-config.test.mjs
```

Four tests pass. They compile the actual inline script templates with the
newline regression, reject invalid IDs, preserve route/query metadata and
reject non-HTTP page URLs. They do not mock analytics providers or send test
payments. Full build, deployment and corrected live event counts remain
unverified until an authorized deployment and its native readbacks.
