// bakers-percentage.js — the pure formula math.
// In baker's percentages, total flour is always 100%. Every other
// ingredient is expressed as a percentage of the flour weight, so a
// formula scales linearly to any batch size.

/** Sum of every ingredient percentage (flour + water + starter + salt + ...). */
export function totalPct(ingredients) {
  return ingredients.reduce((sum, i) => sum + (Number(i.pct) || 0), 0);
}

/** Sum of the flour percentages (the 100% basis — usually 100, but can be split across flours). */
export function flourPct(ingredients) {
  return ingredients
    .filter((i) => i.isFlour)
    .reduce((sum, i) => sum + (Number(i.pct) || 0), 0);
}

/** True for a sourdough starter / levain: itself a mix of flour + water. */
export function isStarter(i) {
  return i.isStarter ?? (!i.isFlour && /starter|levain/i.test(i.name || ""));
}

/**
 * Split a starter weight into its flour and water at a given starter
 * hydration (water per 100 g flour; 100 = fed 1:1).
 */
export function starterSplit(grams, starterHydration = 100) {
  const h = Number.isFinite(Number(starterHydration)) && Number(starterHydration) >= 0 ? Number(starterHydration) : 100;
  const flour = grams * (100 / (100 + h));
  return { flour, water: grams - flour };
}

/**
 * Hydration % of the whole dough = total water / total flour, where the
 * flour and water inside the starter count too (at `starterHydration`,
 * default 100). Liquids are ingredients whose name looks like water/milk/juice
 * unless the ingredient sets `isLiquid`.
 */
export function hydration(ingredients, starterHydration = 100) {
  let flour = flourPct(ingredients);
  let liquid = ingredients
    .filter((i) => !isStarter(i) && (i.isLiquid ?? /water|milk|juice/i.test(i.name)))
    .reduce((sum, i) => sum + (Number(i.pct) || 0), 0);
  for (const i of ingredients.filter(isStarter)) {
    const sp = starterSplit(Number(i.pct) || 0, starterHydration);
    flour += sp.flour;
    liquid += sp.water;
  }
  if (!flour) return 0;
  return Math.round((liquid / flour) * 100);
}

/**
 * Scale a product to a number of finished units and return grams per ingredient.
 *
 * The dough math: total dough weight = unitWeightG * units. Because the
 * percentages sum to `totalPct` (e.g. 197% for a 75%-hydration loaf), the
 * flour weight is `doughTotal * 100 / totalPct`, and each ingredient is then
 * `flourWeight * pct / 100`. This conserves mass exactly.
 *
 * @param {object} product  { name, unitWeightG, ingredients: [{name, pct, isFlour, allergen}] }
 * @param {number} units    how many loaves/units to make
 * @returns {Array<{name, pct, isFlour, allergen, grams, starterFlour?, starterWater?}>}
 *   Starter rows also carry the flour + water inside them (at `product.starterHydration`, default 100).
 */
export function scaleProduct(product, units) {
  const tp = totalPct(product.ingredients);
  const doughTotal = (Number(product.unitWeightG) || 0) * (Number(units) || 0);
  const flourTotal = tp > 0 ? doughTotal * (100 / tp) : 0;
  return product.ingredients.map((i) => {
    const grams = flourTotal * ((Number(i.pct) || 0) / 100);
    const out = { name: i.name, isFlour: !!i.isFlour, allergen: i.allergen || "", pct: Number(i.pct) || 0, grams };
    if (isStarter(i)) {
      const sp = starterSplit(grams, product.starterHydration);
      out.starterFlour = sp.flour;
      out.starterWater = sp.water;
    }
    return out;
  });
}

/** Allergens declared across a product's ingredients, de-duplicated. */
export function allergensOf(product) {
  const set = new Set();
  product.ingredients.forEach((i) => {
    if (i.allergen) i.allergen.split(/[,/]/).forEach((a) => set.add(a.trim()));
  });
  return [...set].filter(Boolean);
}
