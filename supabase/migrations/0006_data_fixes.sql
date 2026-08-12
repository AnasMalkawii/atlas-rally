-- =============================================================================
-- Atlas Rally - 0006 data fixes
-- =============================================================================
-- Safe to run against an existing database, and safe to run more than once.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- Retire flags that cannot be told apart
-- -----------------------------------------------------------------------------
-- Monaco's flag is a red-over-white bicolour. So is Indonesia's. The real
-- differences are a barely perceptible red hue (#f31830 vs #e70011) and an
-- aspect ratio (4:5 vs 2:3) that this game normalises away by rendering every
-- flag at 4:3. As displayed they are the same image.
--
-- That makes the round unwinnable rather than hard: the two countries are
-- ~11,000 km apart, so a reasonable player loses the round to a coin flip.
-- Indonesia is by far the more valuable quiz item, so Monaco steps aside.
--
-- Deactivated rather than deleted, so any finished match that already used it
-- keeps its history intact. To bring it back, set is_active = true here and
-- restore the entry in src/data/countries.ts.

update public.countries
set is_active = false
where code = 'mc';


-- -----------------------------------------------------------------------------
-- Notes on flags that are similar but still fair
-- -----------------------------------------------------------------------------
-- Deliberately kept, because they are distinguishable on screen and being able
-- to tell them apart is a legitimate part of the game:
--
--   Romania / Chad        - different blues (#00319c vs #002664)
--   Netherlands / Luxembourg - clearly different blues (#21468b vs #00a1de)
--   Ireland / Cote d'Ivoire  - mirror images of each other
--
-- If a future flag pair turns out to be genuinely identical as rendered,
-- deactivate one here rather than editing the seed, so the change survives a
-- re-run of `npm run gen:seed`.
