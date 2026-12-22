/**
 * Code 128, set B, drawn as an inline SVG for the courier slips (client round, PLAN F11). It covers the printable ASCII characters
 * (space to ~), which is all an order or sale code uses. No package: the symbol table is below, and the markup contains numbers only.
 */

/** The six bar and space widths of each symbol 0–102, then the three start codes 103–105 (A, B, C). */
const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131", "211412", "211214", "211232",
];
/** The stop symbol has seven widths. */
const STOP = "2331112";
const START_B = 104;
const CHECKSUM_MODULUS = 103;
const FIRST_CHAR = 32;
const LAST_CHAR = 126;

/** True when every character can be drawn in set B. */
export function isCode128B(text: string): boolean {
  if (text.length === 0) return false;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < FIRST_CHAR || code > LAST_CHAR) return false;
  }
  return true;
}

/** The symbol values of a set B text, with the start code, the check symbol and the stop left to the caller. */
function dataValues(text: string): number[] {
  const values: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < FIRST_CHAR || code > LAST_CHAR) {
      throw new RangeError(`Code 128 set B cannot draw character ${code}.`);
    }
    values.push(code - FIRST_CHAR);
  }
  return values;
}

/**
 * The bars and spaces of the code, in modules, as [start x, width] for each bar (spaces are the gaps between them). The total width
 * of the code, quiet zone excluded, is the sum of every width, and is returned as `modules`.
 */
export function code128Bars(text: string): { bars: { x: number; width: number }[]; modules: number } {
  const values = dataValues(text);
  let sum = START_B;
  values.forEach((value, index) => {
    sum += (index + 1) * value;
  });
  const symbols = [START_B, ...values, sum % CHECKSUM_MODULUS];
  const widths: number[] = [];
  for (const symbol of symbols) {
    for (const char of PATTERNS[symbol]) widths.push(Number(char));
  }
  for (const char of STOP) widths.push(Number(char));

  const bars: { x: number; width: number }[] = [];
  let x = 0;
  widths.forEach((width, index) => {
    if (index % 2 === 0) bars.push({ x, width });
    x += width;
  });
  return { bars, modules: x };
}

/**
 * The code as an SVG string: one rectangle per bar, in modules (a viewBox as wide as the code), filled with the current text colour
 * so the print page can make it black. Throws a RangeError for a character set B cannot draw; check with `isCode128B` first.
 */
export function code128Svg(text: string): string {
  const { bars, modules } = code128Bars(text);
  const rects = bars.map((bar) => `<rect x="${bar.x}" y="0" width="${bar.width}" height="100" fill="currentColor"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${modules} 100" preserveAspectRatio="none" width="100%" height="100%" aria-hidden="true" focusable="false">${rects}</svg>`;
}

/** The symbol table as it is for the check. Exposed for the unit test only. */
export const CODE128_PATTERNS = { symbols: PATTERNS, stop: STOP };
