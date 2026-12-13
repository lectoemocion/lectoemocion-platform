# Decisions hygiene: first audit of docs/decisions

**Priority:** low
**Gate:** none
**Next:** decide 0006's status now the player is on Firebase Hosting, then fix the stale facts below in one docs change

Findings from the first read-through of all fifteen ADRs (2026-12-13), when the
Summary/Binds blocks and the generated `_index.md` were added. Nothing here was
changed in the ADRs themselves.

## Contradicts the code

- `0008-one-world-three-sections`: "The collection is a screen, reached by a button
  in the bottom-right corner", and "exactly one screen is on at a time". ADR 0015
  made the collection the `AnimalBook` layer over the world, and ADR 0013 made the
  drawer a layer too. 0008 carries no amendment note pointing at either.
- `0012-prizes-and-the-star-meter` / `0013-child-profiles-and-the-drawer`: the ring
  sits "clear of ... the animals opposite" and the gift tap target was measured
  against "the collection strip"; the strip is gone (0012 notes it, 0013 does not).

## Stale facts

- `0003-runtime-and-animation`: the Context names a TTL-branded panel as first
  target, while "Revisit when" still says "the SMART panel probe". The Results table
  is still empty.
- `0004-enforced-invariants`: "Scoped `AGENTS.md` files exist in `packages/`,
  `apps/player-web/`, and `scripts/`"; `apps/mobile/AGENTS.md` now exists too.
- `0002-firebase-backend`: Status is still "Accepted for planning", though Hosting is
  live (commit 77bcb85, 2026-08-08) and `firebase.json` is committed.

## Merge candidates

- `0012` and `0013` both describe the birth-year adult gate (plausibility rule,
  single gate, not a security control). One should own it and the other link.
- `0012` and `0013` both carry the same "Revisit when" about deleting a child's
  gifts and prize pictures.

## Triggers that fired

- `0006-published-means-reachable`: its own definition says a version is published
  once "a running deployment can serve it". The player has been on Firebase Hosting
  since 2026-08-08 (`deploy:player`, `scripts/verify-deployment.mjs`), so the
  exemption has expired by that clause even though the stated trigger (backend
  persists a manifest) has not fired. Mark it history.
- `0004-enforced-invariants` ("Firebase lands"): not fired, `packages/firebase/` and
  `functions/` do not exist. ("TS 7 support in typescript-eslint": unknown.)
- `0003` (panel probe): unknown, no measurement recorded.
- `0012`/`0013` ("deleting a child takes their gifts"): not fired, but it is owed
  debt, not a trigger: `LocalProfileStore` still removes only `storageKey(id)`
  (`apps/player-web/src/profiles/profileStore.ts:295`), leaving `giftsKey(id)` and
  `lectoemocion.prizeImage.<id>.*`. No plan tracks it.

## Rules with no check

- `0005-content-pipeline-boundaries`: "packages depend in one direction" — only
  Phaser/React/Firebase imports are checked (`scripts/rules.mjs`), not the order
  between workspace packages. Cost cited: a renderer change leaking past one adapter.
- `0005`: "selection is seeded, never `Math.random`" — no guardrail bans
  `Math.random` in packages. Cost cited: non-reproducible personalised resources.
- `0009-one-hosted-player`: "offline launch after a first launch must be verified on
  both platforms before any pilot" — called a release criterion with a test; no such
  test exists (`verify-deployment.mjs` checks cache headers only). Cost cited: a
  tablet that cannot start offline in a school.
- `0011-no-lives-and-drag-only-answers`: "a game offering a drag does not also offer
  a tap" — no test or rule. Cost cited: losing the tap gesture reserved for audio.
- `0013`: "the drawer and the animal book are the only layers over the world" — no
  check.
