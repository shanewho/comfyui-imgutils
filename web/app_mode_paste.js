import { app } from "../../scripts/app.js";

// ComfyUI's own paste handler does nothing in app mode. This passes pasted
// images to the image input's node through node.pasteFiles, the same method
// graph mode uses. Graph mode is left alone.

// Only app mode renders these (the app builder and the graph don't).
const ITEM = '[data-testid="app-mode-widget-item"]';
const EDITABLE = 'input, textarea, [contenteditable]:not([contenteditable="false"])';

let hoveredElement = null;
let closeMenu = () => {};

function toast(detail) {
    app.extensionManager.toast.add({ severity: "warn", summary: "Paste image", detail, life: 4000 });
}

/** The node behind an app mode input, if that input is an image upload. */
function imageNodeFor(item) {
    // The key is "<graph id>:<node id>:<widget name>". The graph id can be out of
    // date in a saved app, so look the node up by the rest, as ComfyUI does.
    const [, nodeId, name] = (item?.dataset.widgetKey ?? "").split(":").map(decodeURIComponent);
    if (!name) return null;
    const node = (app.rootGraph ?? app.graph).getNodeById(nodeId);
    const { required, optional } = node?.constructor.nodeData?.input ?? {};
    const options = (required?.[name] ?? optional?.[name])?.[1];
    return options?.image_upload && typeof node.pasteFiles === "function" ? node : null;
}

/**
 * Browsers name every pasted image "image.png". If the input already points at a
 * missing image.png (say, in a workflow from another machine), its preview would
 * stay broken because the URL doesn't change, so give pasted images their own name.
 * Copied files keep theirs.
 */
function withUniqueName(file) {
    if (!/^image\.\w+$/.test(file.name)) return file;
    return new File([file], file.name.replace("image", `pasted-${Date.now()}`), { type: file.type });
}

function onPaste(e) {
    const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;

    // Text fields keep their paste, except that an image without any text can't
    // go into one of the app's own fields, so it's fine to take that.
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest(EDITABLE) &&
        (!target.closest(ITEM) || e.clipboardData.types.includes("text/plain"))) return;

    // Leave pastes alone while a dialog covers the app.
    if (document.querySelector('[aria-modal="true"]')) return;
    const items = [...document.querySelectorAll(ITEM)]
        .filter((item) => item.getClientRects().length && !item.closest('[aria-hidden="true"], [inert]'));
    const nodes = new Set(items.map(imageNodeFor).filter(Boolean));
    if (!nodes.size) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    closeMenu();

    const hovered = imageNodeFor(hoveredElement?.closest?.(ITEM));
    const node = hovered ?? (nodes.size === 1 ? [...nodes][0] : null);
    if (node) node.pasteFiles(files.map(withUniqueName));
    else toast("This app has several image inputs. Hover over the one you want, then paste.");
}

async function pasteFromClipboard(node) {
    // Browsers only offer clipboard.read on https or localhost.
    if (!navigator.clipboard?.read) {
        toast("The browser doesn't allow this here. Use Cmd/Ctrl+V instead.");
        return;
    }
    try {
        for (const entry of await navigator.clipboard.read()) {
            const type = entry.types.find((t) => t.startsWith("image/"));
            if (!type) continue;
            const blob = await entry.getType(type);
            node.pasteFiles([withUniqueName(new File([blob], `image.${type.split("/")[1]}`, { type }))]);
            return;
        }
        toast("No image found on the clipboard. For copied files, use Cmd/Ctrl+V.");
    } catch (err) {
        console.error("[imgutils] clipboard read failed:", err);
        toast("Couldn't read the clipboard. Allow clipboard access, or use Cmd/Ctrl+V.");
    }
}

function onContextMenu(e) {
    closeMenu();
    // Shift+right-click still opens the browser's own menu.
    if (e.shiftKey || !(e.target instanceof Element) || e.target.closest(EDITABLE)) return;
    const node = imageNodeFor(e.target.closest(ITEM));
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();

    const button = document.createElement("button");
    button.type = "button";
    button.className = "imgutils-paste-menu";
    button.textContent = "Paste image";
    button.style.cssText = `position:fixed; z-index:10000; padding:8px 14px; font-size:13px;
        color:var(--input-text, #ddd); background:var(--comfy-menu-bg, #222);
        border:1px solid var(--border-color, #555); border-radius:6px; cursor:pointer;
        box-shadow:0 4px 12px rgb(0 0 0 / 40%);`;
    document.body.append(button);
    button.style.left = `${Math.min(e.clientX, innerWidth - button.offsetWidth - 4)}px`;
    button.style.top = `${Math.min(e.clientY, innerHeight - button.offsetHeight - 4)}px`;

    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    closeMenu = () => {
        listeners.abort();
        button.remove();
        closeMenu = () => {};
    };
    button.addEventListener("click", () => {
        closeMenu();
        pasteFromClipboard(node);
    });
    window.addEventListener("pointerdown", (ev) => ev.target !== button && closeMenu(), options);
    window.addEventListener("keydown", (ev) => ev.key === "Escape" && closeMenu(), options);
    // Blur events from elements inside the page get here too; only the window's own counts.
    window.addEventListener("blur", (ev) => ev.target === window && closeMenu(), options);
    for (const type of ["wheel", "resize"]) window.addEventListener(type, () => closeMenu(), options);
}

app.registerExtension({
    name: "imgutils.AppModePaste",
    setup() {
        window.addEventListener("pointerover", (e) => { hoveredElement = e.target; }, true);
        window.addEventListener("paste", onPaste, true);
        window.addEventListener("contextmenu", onContextMenu, true);
    },
});
