# Premios: real-world rewards a child buys with letriestrellas

**Priority:** low
**Gate:** blocked:adult accounts (slice A, [backend-and-adult-auth.md](../ongoing/backend-and-adult-auth.md)) and an adult gate on the menu
**Next:** close PR #2 with a comment pointing here (decided by Álvaro, 2026-12-09; not yet done); revisit once adult accounts land

## Decision

Álvaro, 2026-12-09 (/advance decision 27): close PR #2 (`feat/incentives`, open and
conflicting since August 2026) and keep its idea here, rather than keep it open or
revive it now. The branch stays on GitHub for reference; nothing is lost.

## What PR #2 did

Adults promise real-world rewards («30 minutos de fútbol», «elegir la peli del
viernes»), priced in whole letriestrellas, and a child spends the stars they have
earned on them. Adults create, edit and delete coupons from the menu; children open
a shop by pressing the star counter on the map, with the coupons they cannot afford
visible but disabled. Nothing ships by default: no shop until an adult writes a
coupon. Its ADR (0008, on the branch) recorded: buying is redeeming, a coupon is a
standing offer, history snapshots label and price, and the balance is derived from
earned minus spent. The star counter in the top-left corner was a declared exception
to the reach-band rule. Coupons lived in per-device `localStorage`, behind the same
async interface as progress.

## Open doubts (Álvaro's rethink)

- Whether buying should be redeeming, or an adult should approve a purchase before
  the stars go.
- Whether a coupon should be one-shot rather than a standing offer.
- How coupons work at all: he flagged wanting to rethink them when the PR was opened.

## Why it waits

Coupons belong to an adult and a group, so they need adult accounts (slice A) and an
adult gate on the menu; built on `localStorage` now, they would be reworked again when
accounts land.
