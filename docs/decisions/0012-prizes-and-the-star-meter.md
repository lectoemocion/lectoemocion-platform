# ADR 0012: Prizes and the star meter

**Summary:** Stars fill a derived meter toward an adult-set group goal that awards a child-owned gift; nothing is spent; one birth-year gate guards the adult area.
**Binds:** packages/domain/src/prize.ts, apps/player-web/src/world/prizes.ts, apps/player-web/src/world/prizeStore.ts, apps/player-web/src/app/AdultGate.tsx

Date: 2026-08-08  
Status: Accepted

Distilled from the prizes plan, which shipped and was verified on 2026-08-07,
and from the star-flight plan, which shipped on 2026-08-08.

## Context

`Progress.stars` already existed — three letriestrellas per finished chapter,
paid on replays too — with nothing that spent them. [PR #2][pr2] proposed a
coupon shop: adults write priced offers, a child buys them, a balance goes
down. That PR is closed. Its ADR, `0008-incentives-and-the-star-economy.md`,
never reached `main`; this document carries the record of why the concept
changed. It was drafted as 0008 and renumbered to 0012 when it merged: `main`
had reached 0011 in the meantime, and two ADRs cannot share a number.

[pr2]: https://github.com/lectoemocion/lectoemocion-platform/pull/2

## Decision

Letriestrellas fill a meter toward a goal an adult sets. Reaching it awards a
wrapped gift (`Prize` in code, "regalo" on screen — a
second thing named "chest" would collide with the three chests a child already
chooses an animal from). An adult, behind a birth-year gate, says what is
inside; the child opens it and a reveal shows an illustration and a phrase, or
their own words and optionally a photo. Nothing is ever spent as currency.

### The goal is the group's; the gifts are the child's

One record under one owner would have been simpler and is wrong. Progress is
already namespaced by the playing profile's id, so a shared family tablet keeps
two children's stars apart — and a prize ledger keyed by the device would have
put one child's regalo on their sibling's map while their stars stayed
separate. Ownership follows what the thing *is*: a goal is a decision an adult
makes for a family or a class, so it belongs to the group; a gift is something
a child earned, so it belongs to that child, and the photo an adult attached
belongs to the gift.

So there are two records. `lectoemocion.prizeGoal.<group>` holds the line,
`giftsKey(id)` builds `lectoemocion.gifts.<id>` for what one child has earned,
and `PrizeOwners` carries both. `LOCAL_GROUP` names the one implicit group
exactly as `LOCAL_OWNER` names the one implicit profile: at the Firestore stage
each becomes a real id and no caller changes.

`composePrizes` puts the halves back together into the `Prizes` shape every
consumer already reads, so `derivePrizeView` stays the single place a prize's
state is decided and no screen learns that the split exists. The split is a
storage fact, not a domain one.

A record written before the split — one object under
`lectoemocion.prizes.<owner>`, belonging to the device rather than to anyone on
it — is read by nothing and written by nothing. Which child earned those gifts
is recorded nowhere and cannot be inferred, and adopting them under whoever
happens to be playing is the one failure nobody can undo. It is left in place
rather than deleted, because a gift an adult already promised is one they can
still hand over, and throwing away an adult's own words and photo on their
behalf is not the store's call.

### The meter is derived, never stored

```text
filled = starsEarned − Σ prize.costStars
a prize is owed while filled ≥ goal
```

The same trick `deriveWorldView` already used for `pendingReward`: state
computable from what happened is computed, so closing the tab between the last
frame of a game and the ceremony cannot quietly cost a reward. `costStars` is
recorded on the prize at award time, which is what makes a later goal change
safe — lowering the goal owes a prize at once without rewriting what an
earlier prize cost, and raising it just moves the line the same fill is
measured against.

### The meter is the world's only readout

The star on the meter is the meter's picture, so a lifetime total drawn with
the same star beside it is the same symbol carrying two different numbers in
one corner. A child of three reads neither number; what they can use is the one
that says how much further, and collapsing to the meter alone — a count and a
ring, both of the fill — is what makes the corner say one thing.

The lifetime total is not lost, only undrawn: `Progress.stars` is still what
the meter is derived from, and `starsClaimed` still records what each regalo
cost, so a screen that ever needs "how many have you earned in all" can ask
`derivePrizeView` for it rather than keeping a second badge on a child's map.

### The stars arrive; the count does not jump

A finish used to return the child to a world whose count already read the new
total. The three stars the award screen had just shown went nowhere; a larger
number simply replaced a smaller one in a corner the child was not looking at.
For a child of three, arithmetic that happens off-screen did not happen. So the
world comes back showing the **old** count, and the stars fly from where the
child last saw them to the counter, each landing adding one to the count and
one step to the ring.

That makes what the corner draws (`shown`) a deliberate lag behind what was
earned (`filled`), and the lag is a model with rules, not an animation detail:

- **The flight happens on the world, never on the award screen.** After the
  award a child may pass through the chests, the reveal and the gift ceremony,
  one screen at a time; a flight begun on the award screen would have to
  survive two or three screen swaps to reach a counter mounted on none of them.
  The world is the only screen with the counter, and the one a child is
  guaranteed to land on.
- **The lag lives above the screen switch.** The world is unmounted for the
  whole ceremony, so anything remembering the old number inside it would be
  reinitialised from the new truth on return.
- **The world reports its own arrival.** Re-deriving "the world is on screen"
  from the screen ordering would be a second copy of that ordering, drifting
  in silence. The flight starts when the world's own overlay mounts.
- **A decrease snaps.** Reaching the goal spends the meter, so the count falls;
  counting down would add a fourth beat straight after a ceremony that had
  already ended.
- **A cold start, or a change of child, never flies.** Twelve stars on opening
  is a state, not an event; another profile's total is a different fact, not an
  achievement.
- **The readout appears under the first star.** A count of zero is never drawn,
  so a child's first letriestrella brings the readout into being. The first
  flight still aims at where it will be: it is laid out and measured but hidden.

Two corrections made while building it, each a rule for whatever next touches
this seam:

- **Readiness is an identity, not a flag.** The first reading must wait until
  progress and prizes have answered *for the child now selected*. A placeholder
  zero read first spends the cold-start rule, after which the real total
  arrives as an increase and flies. A boolean lags one render behind the
  selection and showed the previous child's total on a profile switch; the
  comparison is "read for this id", made at render.
- **The flight is held while the animal book is over the world**, by the same
  predicate that draws the book — not merely while a stamp is landing. A flight
  behind the book is one the child never sees, landing in a corner the book
  covers.

### A prize is a three-state union

`"unconfigured" | "ready" | "opened"`, one object rather than optional fields,
so "opened but never configured" cannot be written down. `content` only exists
on the two states that have it; there is no state where it is present-but-null.

### The preset key is a closed literal union, not a branded id

`PrizePresetKey` is `"patio" | "mesa" | "puerta" | "habitacion"`. The player's
illustration lookup switches over it and closes with `assertNever`, and the
catalog's phrase table is a `Record<PrizePresetKey, string>` — so a preset
added to the union without a picture or a phrase fails to compile. A branded
string id would accept the new key silently at every call site and render a
child nothing at the one that matters.

### The gate is a birth year, and there is one of it

`isAdultBirthYear` guards entry to the adult area as a whole, once per visit —
not each individual control inside it. It is sized to the actual threat, a
curious three-year-old with a finger, not to a determined adult: a four-digit
year is past what that child can do, and costs a literate adult two seconds.
Every present and future adult control inherits the one gate instead of growing
its own, and there is one place to change if the mechanism ever needs to be
stronger.

Merging profiles briefly made that untrue — a second gate, a field over
`adultGate.ts` in `@lectoemocion/domain`, sat at `src/app/adult/AdultGate.tsx`
beside the drawer's keypad. The keypad won and the field is gone, along with
the domain module and the `.prize-gate*` stylesheet classes that existed only
for it. `src/app/AdultGate.tsx` is the survivor: a full-screen pad over
`src/profiles/adultYear.ts`, built to be put in front of anything, and the
adult area is now one of its callers rather than the owner of a gate.

The gate therefore lives *outside* the directory it guards, which is what
`scripts/check-adult-gate.mjs` had to be read against rather than changed for:
the rule is that `adult/index.tsx` is the only module importable from outside
`src/app/adult/`, and a gate that is not inside that directory does not weaken
it. Nothing behind the gate is mounted until it is answered, and `unlocked`
is `AdultArea`'s own state — leaving the area unmounts it, so a device left on
the map is a device a child cannot walk back into the settings on.

## Rejected alternatives

**The coupon shop of PR #2.** A balance that goes down, a shelf of standing
offers, a purchase history: a three-year-old has to hold a price list, a
running balance, and a choice at once. Watching a meter fill needs none of
that — it is the mechanism that actually teaches waiting at this age, because
the child's only job is to notice progress, not to reason about value.

**Flying the stars on the award screen**, where they already are. See above:
the counter is not on that screen, and the ceremonies that may follow it
would have to be survived by the animation.

**Resetting the meter only on opening.** Consuming `costStars` at open time
instead of award time throws away every letriestrella earned while a gift sits
unopened — exactly the tab-close failure `deriveWorldView` already exists to
avoid for the world's own reward. Consuming it at award time keeps the meter
refilling immediately, so no star a child earns is ever provisionally at risk.

**A branded `PrizePresetId`.** Reads as more disciplined than a literal union,
but a branded string is still just a string at the type checker: a new preset
id compiles everywhere, including the illustration switch, and renders
nothing. The literal union is what turns a missing picture into a build
failure instead of a blank card in a child's hands.

## What this binds

**A ceremony holds its subject as an id chosen once, never a value re-derived
from a list that can filter it out mid-render.** The reveal screen originally
read its prize from `pending`, which `derivePrizeView` defines as *unopened*
prizes — so opening a gift removed it from the very list the screen was
reading, and every unit test still passed because each one asserted the pure
derivation in isolation, not the wiring. Any screen whose subject must survive
a state change triggered by that screen's own action follows this rule.

**A derived view names every question a screen asks of it, rather than letting
two screens read one list differently.** `pending` answered "is a gift waiting
for the child?", and the adult area read the same list as "which gifts have I
still to fill in?" — so a gift already prepared was offered again under a blank
form, and an adult with two queued could not tell them apart. `PrizeView` now
carries `unprepared` and `prepared` beside it. The rule is that
`derivePrizeView` stays the one place a prize's state is given a meaning; a
screen that needs a different meaning asks for it there.

**A touch target is proven reachable in the real layout it ships in, not only
in a component test's DOM.** The world's waiting gift rendered correctly and
passed every component test while sharing a hit region with the collection
strip below it on wider viewports, which absorbed the tap first — a class of
overlap jsdom cannot detect. `pnpm test:e2e` in a real browser, at the
viewports the player ships to, is required for any change touching the world or
a ceremony for exactly this reason.

That strip is gone: the animals became a modal book, and `.world__gift` is now
measured against `.tab-bar__tabs`, the tallest thing left in the bottom band.
The rule is what survives the layout that produced it — a number in a
stylesheet that clears something is only true of the something it was measured
against, and it has to be re-measured when that changes.

## Revisit when

- A group's prizes need to live in Firestore. `PrizeStore` is already
  owner-keyed and async, mirroring `ProgressStore`, so this is an
  implementation swap behind the interface rather than a redesign: `group`
  becomes a `GroupId` and `child` a child record's id.
- **Deleting a child has to take their gifts with it.** `LocalProfileStore`
  removes `storageKey(id)` when a profile is deleted; it does not yet remove
  `giftsKey(id)` or the pictures under `lectoemocion.prizeImage.<id>.*`, which
  became that child's only with this split. The pictures cannot be enumerated
  through the `Storage` slice the stores are given, so this is a change to that
  seam rather than a line, and it is the next thing owed here.
- **Something pays letriestrellas without unmounting the world.** The arrival
  rule learns the world is on screen only from a mount — a one-shot signal, not
  an arrive/leave pair. Today every increase comes from a finish, which always
  leaves the world for the award screen, so every increase gets a fresh mount.
  The first thing that pays stars while the world stays up would leave the
  count permanently behind the truth; giving the arrival an arrive/leave pair
  is the fix, and it belongs in the same change.
- A fifth preset place is wanted. Adding it to `PrizePresetKey` is the one
  change; the compiler names every switch and record that then needs a case.
- The gate needs to resist more than a curious child — a family sharing one
  device wanting a second layer, say. That is a different problem, belongs
  with real accounts and identity, and should not turn this gate into
  something it explicitly is not.
