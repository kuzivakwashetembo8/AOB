# Muzzle flash visual follow-up

**Low priority · Deferred**  
Reported during the North Heights review of [PR #45](https://github.com/kuzivakwashetembo8/AOB/pull/45) at `621a717`.

In first-person view, fire the M4A1 against a daylight backdrop. The muzzle spark forms a sharply pointed star with thin, evenly spaced rays. It looks like a sketch. The desired effect is a fuller, painterly burst with an irregular flame shape, a bright core and softer edges.

When revisiting the effect, check single shots and sustained fire in both camera views. Keep the flare anchored to the barrel and preserve the five-metre light on the surroundings. The weapon body should stay unaffected by that light.

The current effect in `src/game/character/reese-muzzle-spark-010.ts` remains unchanged.
