# Customer account and shopping improvements

## Behavior

- Signed-in My Pocket button opens account destinations, theme and sign-out. Guest theme/sign-in behavior remains available. Escape restores focus.
- Main account navigation shows overview, orders, preorders, saved items and pull list; secondary account sections remain under an accessible native disclosure.
- Overview uses actual owned orders, pull holds, saved cover selections and linked balances. Unavailable data is reported rather than shown as zero. Account changes clear cached private data.
- Pull lists show active, requested and stopped subscriptions; stopping affects future pulls only. Existing receiving/holds and exact-cover preorder checkout remain separate.
- Upcoming previews use stored upcoming issues or the existing public FOC catalog. Matching reuses receiving's canonical series key and regular-cover policy, adds publisher checks, and rejects ambiguous matches. No guessed images, variants or dates are created. Queries are store-scoped and bounded; public previews cache for five minutes.
- Private holds require authentication and the linked customer ID both in the query and output filter. Output omits private inventory notes and cost.
- Orders distinguish payment from fulfillment. Resume payment uses the existing ownership-checked endpoint and preserves unrelated cart items. Only succeeded Stripe payments count as purchases.
- Checkout funnel events add shipping/payment stages and exits/setup errors without customer contact details, addresses, client secrets or raw error messages.
- Merchant feed excludes known raw reference images for graded products and labels graded goods used. Actual slab photos and saved grades/certificates remain inventory inputs, never inferred as verified facts from titles.

## Validation

Targeted account, pull-list, receiving, payment-resume and Merchant feed checks passed. Shared frontend tests include dashboard partial failures, unlinked balances, stopped series, successful-payment-only analytics, deduplication and cart isolation. Desktop and 390px phone previews checked navigation, Escape/focus return, filters, secondary options, credit view, theme changes and horizontal overflow. Preview used sample accounts only; no customer subscriptions, payments or inventory were changed.

## Activation and external inputs

The Worker deployment releases the pull-list page/API and feed safeguards. Shared Webflow scripts require updated immutable pins for wo-ui.js, account-loader.js (loads matching account.js/CSS), storefront-checkout.js with updated SRI, plus the previously prepared homepage assets. Webflow backup returned 403 missing_scopes (backups:write); no alternate-tool bypass or Webflow write is permitted. Publishing the old script pins alone does not activate the new assets.

Merchant Center account access/ID and actual slab photo/certificate locations have been requested. Until access is supplied, do not claim Merchant Center registration or approvals are complete. Existing feed URL: https://www.themanapocket.com/feeds/google-shopping.xml. Use the existing verified business shipping/return terms; do not invent handling times or start paid ads.

Google setup: in Merchant Center add a product data source from a file URL, use the XML feed above, and configure its fetch schedule. Verify the existing domain/account claim and review processing diagnostics before claiming products are listed.

Sources checked December 23, 2026:
- https://support.google.com/merchants/answer/12158380?hl=en
- https://support.google.com/merchants/answer/14991445?hl=en
- https://support.google.com/merchants/answer/6324350?hl=en

The stopped sports photo recovery automation remains stopped. No database schema, secrets or Whatnot integration changes.
