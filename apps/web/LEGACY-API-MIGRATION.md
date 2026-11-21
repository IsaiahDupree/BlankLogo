# Legacy API hostname migration

The web deployment can be prepared to serve the legacy API hostname without
changing the website's normal routes. When both
`BLANKLOGO_LEGACY_API_HOST` and `BLANKLOGO_LEGACY_API_ORIGIN` are set at
build time, an exact-host rewrite sends that hostname's requests to the
specified HTTPS origin. Neither variable is configured by this change.
Setting only one, specifying an invalid origin, or routing the host back to
itself fails the build. The only admitted legacy host is
`blank-logo-api.vercel.app`; the web middleware excludes that host so its
preflights and uploads reach the rewrite before any session middleware.

This is a compatibility bridge, not a complete consolidation. It keeps the
separate upstream API and worker. Before enabling it or retiring any project:

1. Verify which deployed API and worker handle current jobs, and identify
   consumers of the legacy Vercel hostname.
2. Compare the current Vercel API's behavior with the proposed upstream,
   including methods, authorization, errors, webhooks and job status.
3. Verify that the legacy hostname can be transferred to the web project and
   establish a rollback plan before changing the alias.
4. Run a full build and test the deployment platform's proxy behavior,
   including uploads up to the supported product limit. The local routing and
   proxy tests do not prove Vercel accepts large uploads or that its deployed
   routing works.
5. Preserve the existing Stripe webhook and keep disabled schedules and Git
   deployments disabled. A cloud build or deployment requires the owner's
   authorization for the exact workload and expense.

With the project's dependencies installed, run the bounded local checks with:

```sh
node --test apps/web/legacy-api-rewrites.test.cjs \
  apps/web/legacy-api-routing.integration.test.cjs \
  apps/web/legacy-api-proxy.integration.test.cjs
```

The web layout bundles the Inter Latin variable font locally instead of
downloading it during a build. The file is from `@fontsource-variable/inter`
version 5.2.8; its Open Font License is in `src/app/fonts/OFL-Inter.txt`.

`legacy-api-app.integration.test.cjs` is run after a full build by the
isolated Orion harness. It checks the built middleware matcher and forwards
OPTIONS, 6 MiB and streamed 500 MiB requests to a local HTTPS upstream. It
does not establish Vercel's hosted limits or upstream service parity.
