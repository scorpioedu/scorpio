/** Typeset simple SI quantities in plain coursework. Leave authored Markdown math,
 * diagrams, links and compound expressions alone. Never transform the stored answer. */
export function typesetQuantities(text: string) {
  if (/[$`\\[\]<>]/.test(text)) return text;
  return text.replace(
    /(^|[\s(=])([+-]?\d+(?:\.\d+)?) (m\/s\^2|m\/s|kg|cm|mm|km|m|s|N|J|Hz|Pa|W|V|A|C|T)(?=[ ,;:!?.)\n]|$)/g,
    (_, before: string, value: string, unit: string) =>
      before + "$" + value + "\\,\\mathrm{" + unit + "}$",
  );
}
