# comfyui-imgutils

ComfyUI custom nodes for working with images/batches without the UI slowdown of the stock preview.

## Preview Image (Scrub)

Like the built-in `Preview Image` node, but for a single image or a large batch/video clip it shows one frame at a time instead of rendering every frame on the node. Includes prev/next buttons (click or hold to auto-advance), a draggable frame slider, left/right arrow-key stepping, a frame counter, and an "Open" button to view the current frame full-size in a new tab.

## Install

Clone (or symlink) this repo into your ComfyUI `custom_nodes` directory:

```
cd ComfyUI/custom_nodes
git clone https://github.com/shanewho/comfyui-imgutils.git
```

Restart ComfyUI.
