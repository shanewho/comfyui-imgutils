import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";

const NODE_TYPE = "UploadImagesToFolder";

function injectStyle() {
    if (document.getElementById("imgutils-upload-style")) return;
    const style = document.createElement("style");
    style.id = "imgutils-upload-style";
    style.textContent = `
        .imgutils-upload { box-sizing:border-box; width:100%; height:100%; padding:8px;
            display:flex; flex-direction:column; align-items:center; justify-content:center;
            gap:6px; text-align:center; font-size:12px; color:#ccc; background:#1c1c1c;
            border:2px dashed #555; border-radius:4px; cursor:pointer; user-select:none;
            overflow:auto; }
        .imgutils-upload:hover, .imgutils-upload:focus { outline:none; border-color:#5b9dd9; }
        .imgutils-upload.imgutils-over { border-color:#5b9dd9; background:#22303c; }
        .imgutils-upload-status { white-space:pre-line; overflow-wrap:anywhere; color:#8fc98f; }
        .imgutils-upload-status.imgutils-error { color:#e58a8a; }
    `;
    document.head.appendChild(style);
}

const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes("Files");

function selectedUploadNode() {
    const focused = document.activeElement?.closest?.(".imgutils-upload");
    if (focused) return focused._imgutilsNode;
    const selected = Object.values(app.canvas?.selected_nodes ?? {});
    return selected.length === 1 && selected[0].type === NODE_TYPE ? selected[0] : null;
}

app.registerExtension({
    name: "imgutils.UploadImagesToFolder",

    setup() {
        // Capture phase, so this runs before ComfyUI's own paste handler, which
        // would otherwise turn the pasted images into Load Image nodes.
        window.addEventListener("paste", (e) => {
            const files = [...(e.clipboardData?.files ?? [])];
            if (!files.length) return;
            const node = selectedUploadNode();
            if (!node) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            node._imgutilsUpload(files);
        }, true);
    },

    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== NODE_TYPE) return;

        injectStyle();

        const onNodeCreated = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = onNodeCreated?.apply(this, arguments);

            const root = document.createElement("div");
            root.className = "imgutils-upload";
            root.tabIndex = 0;
            root._imgutilsNode = this;

            const hint = document.createElement("div");
            hint.textContent = "Drop images here, click to browse, or select this node and paste";
            const status = document.createElement("div");
            status.className = "imgutils-upload-status";

            const picker = document.createElement("input");
            picker.type = "file";
            picker.multiple = true;
            picker.accept = "image/*";
            picker.style.display = "none";
            root.append(hint, status, picker);

            const setStatus = (text, isError = false) => {
                status.textContent = text;
                status.classList.toggle("imgutils-error", isError);
            };

            const uploadAll = async (files) => {
                const folder = String(this.widgets.find((w) => w.name === "folder")?.value ?? "")
                    .trim().replace(/^[/\\]+|[/\\]+$/g, "");
                if (!folder) {
                    setStatus("Enter a folder name first", true);
                    return;
                }

                const images = files.filter((f) => f.type.startsWith("image/"));
                const problems = files.filter((f) => !images.includes(f))
                    .map((f) => `${f.name}: not an image, skipped`);

                let done = 0;
                for (const [i, file] of images.entries()) {
                    setStatus(`Uploading ${i + 1} / ${images.length}…`);
                    try {
                        const body = new FormData();
                        body.append("image", file, file.name);
                        body.append("type", "input");
                        body.append("subfolder", folder);
                        // Without "overwrite", the server renames on a name clash.
                        const resp = await api.fetchApi("/upload/image", { method: "POST", body });
                        if (!resp.ok) throw new Error(`upload failed (${resp.status})`);
                        done++;
                    } catch (err) {
                        console.error("[imgutils] upload failed:", file.name, err);
                        problems.push(`${file.name}: ${err.message}`);
                    }
                }
                const summary = `${done} image${done === 1 ? "" : "s"} added to input/${folder}`;
                setStatus([summary, ...problems].join("\n"), problems.length > 0);
            };

            // Batches run one after another, so a second drop waits for the first.
            let queue = Promise.resolve();
            this._imgutilsUpload = (files) => {
                queue = queue.then(() => uploadAll(files));
                return queue;
            };

            root.addEventListener("click", (e) => {
                if (e.target !== picker) picker.click();
            });
            picker.addEventListener("change", () => {
                const files = [...picker.files];
                picker.value = "";
                if (files.length) this._imgutilsUpload(files);
            });

            root.addEventListener("dragover", (e) => {
                if (!hasFiles(e)) return;
                e.preventDefault();
                e.stopPropagation();
                root.classList.add("imgutils-over");
            });
            root.addEventListener("dragleave", () => root.classList.remove("imgutils-over"));
            root.addEventListener("drop", (e) => {
                root.classList.remove("imgutils-over");
                if (!hasFiles(e)) return;
                e.preventDefault();
                e.stopPropagation();
                this._imgutilsUpload([...e.dataTransfer.files]);
            });

            this.addDOMWidget("upload_area", "imgutils.upload", root, {
                serialize: false,
                hideOnZoom: false,
                getMinHeight: () => 110,
            });

            return r;
        };

        // Drops on the rest of the node (title, folder field) work too.
        nodeType.prototype.onDragOver = (e) => hasFiles(e);
        nodeType.prototype.onDragDrop = function (e) {
            if (!hasFiles(e)) return false;
            this._imgutilsUpload([...e.dataTransfer.files]);
            return true;
        };
    },
});
