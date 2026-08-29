import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const NODE_TYPE = "PreviewImageScrubber";

const HOLD_DELAY = 400; // ms before auto-repeat kicks in
const HOLD_INTERVAL = 90; // ms between auto-repeat steps

function imageURL(info, rand) {
    const params = new URLSearchParams({
        filename: info.filename,
        subfolder: info.subfolder ?? "",
        type: info.type ?? "temp",
        rand,
    });
    return api.apiURL(`/view?${params.toString()}`);
}

function injectStyle() {
    if (document.getElementById("imgutils-scrub-style")) return;
    const style = document.createElement("style");
    style.id = "imgutils-scrub-style";
    style.textContent = `
        .imgutils-scrub { display:flex; flex-direction:column; width:100%; height:100%;
            background:#111; border-radius:4px; overflow:hidden; }
        .imgutils-scrub-imgwrap { position:relative; flex:1 1 auto; min-height:0;
            display:flex; align-items:center; justify-content:center; background:#000; }
        .imgutils-scrub-imgwrap img { width:100%; height:100%; object-fit:contain;
            pointer-events:none; }
        .imgutils-scrub-empty { position:absolute; inset:0; display:flex;
            align-items:center; justify-content:center; color:#888; font-size:12px; }
        .imgutils-scrub-slider-row { padding:4px 8px 0; background:#1c1c1c; flex:0 0 auto; }
        .imgutils-scrub-slider-row input[type=range] { width:100%; margin:0; cursor:pointer;
            accent-color:#5b9dd9; }
        .imgutils-scrub-slider-row input[type=range]:disabled { cursor:default; opacity:0.4; }
        .imgutils-scrub-controls { display:flex; align-items:center; gap:6px;
            padding:4px 6px; background:#1c1c1c; flex:0 0 auto; outline:none; }
        .imgutils-scrub-btn { cursor:pointer; background:#333; color:#eee; border:1px solid #444;
            border-radius:3px; padding:2px 8px; font-size:12px; line-height:16px; }
        .imgutils-scrub-btn:hover:not(:disabled) { background:#454545; }
        .imgutils-scrub-btn:disabled { opacity:0.4; cursor:default; }
        .imgutils-scrub-label { flex:1 1 auto; text-align:center; color:#ccc;
            font-size:12px; user-select:none; }
        .imgutils-scrub-open { flex:0 0 auto; }
        .imgutils-scrub:focus { outline:none; }
        .imgutils-scrub:focus-visible { box-shadow:inset 0 0 0 2px #5b9dd9; }
    `;
    document.head.appendChild(style);
}

app.registerExtension({
    name: "imgutils.PreviewImageScrubber",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_TYPE) return;

        injectStyle();

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = onNodeCreated?.apply(this, arguments);

            this._scrubImages = [];
            this._scrubIndex = 0;
            this._scrubRand = 0;
            this._scrubPromoted = new Map(); // frame index -> promoted {filename,subfolder,type}

            const root = document.createElement("div");
            root.className = "imgutils-scrub";
            root.tabIndex = 0;

            const imgWrap = document.createElement("div");
            imgWrap.className = "imgutils-scrub-imgwrap";
            const img = document.createElement("img");
            img.draggable = false;
            const empty = document.createElement("div");
            empty.className = "imgutils-scrub-empty";
            empty.textContent = "No image";
            imgWrap.append(img, empty);

            const sliderRow = document.createElement("div");
            sliderRow.className = "imgutils-scrub-slider-row";
            const slider = document.createElement("input");
            slider.type = "range";
            slider.min = "0";
            slider.step = "1";
            sliderRow.append(slider);

            const controls = document.createElement("div");
            controls.className = "imgutils-scrub-controls";

            const btnLeft = document.createElement("button");
            btnLeft.type = "button";
            btnLeft.textContent = "◀";
            btnLeft.className = "imgutils-scrub-btn";

            const label = document.createElement("span");
            label.className = "imgutils-scrub-label";

            const btnRight = document.createElement("button");
            btnRight.type = "button";
            btnRight.textContent = "▶";
            btnRight.className = "imgutils-scrub-btn";

            const btnOpen = document.createElement("button");
            btnOpen.type = "button";
            btnOpen.textContent = "Open ⤢";
            btnOpen.className = "imgutils-scrub-btn imgutils-scrub-open";

            controls.append(btnLeft, label, btnRight, btnOpen);
            root.append(imgWrap, sliderRow, controls);

            const updateView = () => {
                const total = this._scrubImages.length;
                if (!total) {
                    img.style.display = "none";
                    empty.style.display = "flex";
                    label.textContent = "0 / 0";
                    btnLeft.disabled = btnRight.disabled = btnOpen.disabled = slider.disabled = true;
                    slider.max = "0";
                    slider.value = "0";
                    return;
                }
                this._scrubIndex = Math.max(0, Math.min(this._scrubIndex, total - 1));
                const info = this._scrubImages[this._scrubIndex];
                img.src = imageURL(info, this._scrubRand);
                img.style.display = "block";
                empty.style.display = "none";
                label.textContent = `${this._scrubIndex + 1} / ${total}`;
                btnLeft.disabled = this._scrubIndex === 0;
                btnRight.disabled = this._scrubIndex === total - 1;
                btnOpen.disabled = false;
                slider.disabled = total <= 1;
                slider.max = String(total - 1);
                if (Number(slider.value) !== this._scrubIndex) {
                    slider.value = String(this._scrubIndex);
                }
            };
            this._scrubUpdateView = updateView;

            const step = (dir) => {
                const total = this._scrubImages.length;
                if (!total) return;
                const next = Math.max(0, Math.min(this._scrubIndex + dir, total - 1));
                if (next === this._scrubIndex) return;
                this._scrubIndex = next;
                updateView();
            };

            const stopHold = () => {
                clearTimeout(this._scrubHoldTimeout);
                clearInterval(this._scrubHoldInterval);
                this._scrubHoldTimeout = null;
                this._scrubHoldInterval = null;
            };

            const startHold = (dir) => {
                stopHold();
                step(dir);
                this._scrubHoldTimeout = setTimeout(() => {
                    this._scrubHoldInterval = setInterval(() => step(dir), HOLD_INTERVAL);
                }, HOLD_DELAY);
            };

            btnLeft.addEventListener("pointerdown", (e) => {
                e.preventDefault();
                e.stopPropagation();
                startHold(-1);
            });
            btnRight.addEventListener("pointerdown", (e) => {
                e.preventDefault();
                e.stopPropagation();
                startHold(1);
            });
            for (const ev of ["pointerup", "pointerleave", "pointercancel"]) {
                btnLeft.addEventListener(ev, stopHold);
                btnRight.addEventListener(ev, stopHold);
            }

            btnOpen.addEventListener("click", async (e) => {
                e.stopPropagation();
                if (!this._scrubImages.length) return;
                const index = this._scrubIndex;
                const info = this._scrubImages[index];

                // Open the tab synchronously (inside the click handler) so
                // popup blockers don't swallow it once we go async below.
                const tab = window.open("", "_blank");

                const already = this._scrubPromoted.get(index);
                if (already) {
                    if (tab) tab.location.href = imageURL(already, this._scrubRand);
                    return;
                }

                try {
                    const resp = await api.fetchApi("/imgutils/promote_frame", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            filename: info.filename,
                            subfolder: info.subfolder ?? "",
                            type: info.type ?? "temp",
                        }),
                    });
                    if (!resp.ok) throw new Error(`promote_frame failed: ${resp.status}`);
                    const saved = await resp.json();
                    this._scrubPromoted.set(index, saved);
                    if (tab) tab.location.href = imageURL(saved, this._scrubRand);
                } catch (err) {
                    console.error("[imgutils] failed to save frame to outputs:", err);
                    if (tab) tab.close();
                }
            });

            slider.addEventListener("pointerdown", (e) => e.stopPropagation());
            slider.addEventListener("input", () => {
                if (!this._scrubImages.length) return;
                this._scrubIndex = Math.max(0, Math.min(Number(slider.value), this._scrubImages.length - 1));
                updateView();
            });

            root.addEventListener("keydown", (e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                e.preventDefault();
                e.stopPropagation();
                if (e.repeat) return; // we drive our own repeat rate, ignore OS key-repeat
                startHold(e.key === "ArrowLeft" ? -1 : 1);
            });
            root.addEventListener("keyup", (e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") stopHold();
            });
            root.addEventListener("blur", stopHold);
            root.addEventListener("pointerdown", () => root.focus());

            // The node's Python side returns frames under a non-standard UI key
            // (not "images"), which is what actually keeps both the legacy
            // canvas carousel and the newer Vue node-card media grid from
            // auto-rendering — both key specifically off an "images" field.
            // Naming this widget "$$canvas-image-preview" is just a cheap extra
            // safety net for the legacy canvas path (see showCanvasImagePreview
            // in core): it skips adding its own carousel widget if one with
            // this exact name already exists.
            // No computeSize override here on purpose: setting one shadows the
            // DOM widget's built-in computeLayoutSize, which is what lets the
            // widget (and therefore the image) grow/shrink as the node is
            // resized. getMinHeight/getMaxHeight drive that instead.
            const widget = this.addDOMWidget("$$canvas-image-preview", "imgutils.scrubber", root, {
                serialize: false,
                hideOnZoom: false,
                getMinHeight: () => 220,
                getMaxHeight: () => 1e6,
            });

            updateView();

            return r;
        };

        const onExecuted = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (message) {
            const r = onExecuted?.apply(this, arguments);
            this._scrubImages = message?.imgutils_frames || [];
            this._scrubIndex = 0;
            this._scrubRand = Date.now();
            this._scrubPromoted = new Map();
            this._scrubUpdateView?.();
            // Fetch+decode every frame now, in the background, so a fast hold
            // on next/prev later swaps already-cached images instead of racing
            // the network per step (which is what made scrubbing skip frames).
            // Keep references around so the browser doesn't drop the decoded
            // bitmaps before they're used.
            this._scrubPreload = this._scrubImages.map((info) => {
                const preload = new Image();
                preload.src = imageURL(info, this._scrubRand);
                return preload;
            });
            return r;
        };

        const onRemoved = nodeType.prototype.onRemoved;
        nodeType.prototype.onRemoved = function () {
            clearTimeout(this._scrubHoldTimeout);
            clearInterval(this._scrubHoldInterval);
            onRemoved?.apply(this, arguments);
        };
    },
});
