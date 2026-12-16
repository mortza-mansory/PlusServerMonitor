export function showDialog(title, content, closeText) {
    const overlay = document.createElement("div");
    overlay.className = "overlay";
    const box = document.createElement("div");
    box.className = "dialog";
    const h = document.createElement("div");
    h.className = "dialog-title";
    h.textContent = title;
    const close = document.createElement("button");
    close.className = "btn primary";
    close.textContent = closeText;
    close.onclick = () => overlay.remove();
    overlay.onclick = (e) => { if (e.target === overlay)
        overlay.remove(); };
    box.append(h, content, close);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
}
