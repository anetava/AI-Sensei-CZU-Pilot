export const standardCapacity = Object.freeze({ available: 90, repair: 45 });
export const capacityRange = Object.freeze({
  available: { min: 60, max: 180, step: 5 },
  repair: { min: 15, max: 90, step: 5 },
});
const firstService = 60;
const inspection = 30;

export function validCapacity(input) {
  return (
    input != null &&
    typeof input === 'object' &&
    Object.keys(input).length === 2 &&
    Object.entries(capacityRange).every(
      ([key, range]) =>
        Number.isInteger(input[key]) &&
        input[key] >= range.min &&
        input[key] <= range.max &&
        input[key] % range.step === 0,
    )
  );
}

export function capacityResult(input) {
  if (!validCapacity(input)) throw new RangeError('Workshop parameters out of range.');
  const required = firstService + inspection + input.repair;
  return { required, margin: input.available - required, beforeRepair: firstService + inspection };
}

export function capacityEvidence(input, language) {
  const { required, margin } = capacityResult(input);
  const en = language === 'en';
  const outcome =
    margin < 0
      ? (en ? 'shortfall' : 'chybí') + ' ' + -margin + ' min'
      : margin > 0
        ? (en ? 'spare time' : 'rezerva') + ' ' + margin + ' min'
        : en
          ? 'exactly enough time'
          : 'čas vychází přesně';
  return en
    ? `Workshop model with the part in stock: ${input.available} min available, service 60 + inspection 30 + repair ${input.repair} = ${required} min required (${outcome}).`
    : `Model dílny při dostupném dílu: k dispozici ${input.available} min, údržba 60 + prohlídka 30 + oprava ${input.repair} = celkem ${required} min (${outcome}).`;
}
