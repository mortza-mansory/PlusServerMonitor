export const presets: Record<string, string> = {
  crimson: "#ed3237",
  blue: "#2f7de1",
  teal: "#159a8c",
  lightblue: "#4db6e2",
  violet: "#7c5cd6",
};

export function applyTheme(preset: string, dark: boolean): void {
  const root = document.documentElement;
  root.style.setProperty("--accent", presets[preset] ?? presets.crimson);
  root.dataset.theme = dark ? "dark" : "light";
}
