export type Lang = "fa" | "en";
const dicts: Record<Lang, Record<string, string>> = { fa: {}, en: {} };

export async function loadArb(): Promise<void> {
  dicts.fa = await (await fetch("app_fa.arb")).json();
  dicts.en = await (await fetch("app_en.arb")).json();
}

export class L10n {
  lang: Lang;
  constructor(lang: Lang) { this.lang = lang; }
  t(key: string): string { return dicts[this.lang][key] ?? key; }
  get rtl(): boolean { return this.lang === "fa"; }
  date(d: Date): string {
    const p = (n: number) => String(n).padStart(2, "0");
    const clock = `${p(d.getHours())}:${p(d.getMinutes())}`;
    if (this.lang === "en") {
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}  ${clock}`;
    }
    const [jy, jm, jd] = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    return `${jy}-${p(jm)}-${p(jd)}  ${clock}`;
  }
}

function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100)
    + Math.floor((gy2 + 399) / 400) + gd + gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  if (days < 186) return [jy, 1 + Math.floor(days / 31), 1 + (days % 31)];
  return [jy, 7 + Math.floor((days - 186) / 30), 1 + ((days - 186) % 30)];
}
