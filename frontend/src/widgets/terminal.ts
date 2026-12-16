import { L10n } from "./l10n.js";

export class Terminal {
  el: HTMLDivElement;
  private body: HTMLDivElement;
  constructor(private l10n: () => L10n) {
    this.el = document.createElement("div");
    this.el.className = "terminal hidden";
    this.el.dir = "ltr";
    const head = document.createElement("div");
    head.className = "terminal-head";
    const title = document.createElement("span");
    title.textContent = "terminal";
    const copy = document.createElement("button");
    copy.className = "btn small";
    copy.textContent = "copy";
    copy.onclick = () => navigator.clipboard.writeText(this.body.innerText);
    head.append(title, copy);
    this.body = document.createElement("div");
    this.body.className = "terminal-body";
    this.el.append(head, this.body);
  }
  toggle(): void { this.el.classList.toggle("hidden"); }
  log(line: string): void {
    const div = document.createElement("div");
    const lower = line.toLowerCase();
    div.className = "log-line" +
      (lower.includes("error") || lower.includes("failed") ? " err" :
       lower.includes("warning") ? " warn" :
       lower.includes("connected") || lower.includes("verified") ? " ok" : "");
    div.textContent = `[${this.l10n().date(new Date())}] ${line}`;
    this.body.appendChild(div);
    while (this.body.children.length > 500) this.body.firstChild?.remove();
    this.body.scrollTop = this.body.scrollHeight;
  }
}
