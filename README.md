# comfyui-imgutils

ComfyUI custom nodes for working with images/batches without the UI slowdown of the stock preview.

## Preview Image (Scrub)

Like the built-in `Preview Image` node, but for a single image or a large batch/video clip it shows one frame at a time instead of rendering every frame on the node. Includes prev/next buttons (click or hold to auto-advance), a draggable frame slider, left/right arrow-key stepping, a frame counter, and an "Open" button to view the current frame full-size in a new tab.

## Upload Images to Folder

Puts multiple images in a folder inside ComfyUI's `input` directory. Type a folder name (e.g. `test1`), then drop images on the node, click it to browse, or select it and paste (Cmd/Ctrl+V). The images are uploaded to `input/test1` right away, without running the workflow. The folder is created if needed, and an image whose name is already taken by a different image is renamed instead of overwriting it. The `folder_path` output is the folder's full path.

## Paste images in app mode

Not a node: this makes paste work for the built-in `Load Image` node in ComfyUI's app mode, where it normally does nothing. Press Cmd/Ctrl+V, or right-click the image input and choose "Paste image" (Shift+right-click opens the browser's own menu). If the app has several image inputs, hover over the one you want before pressing Cmd/Ctrl+V. Graph mode is unchanged.

## Install

Clone (or symlink) this repo into your ComfyUI `custom_nodes` directory:

```
cd ComfyUI/custom_nodes
git clone https://github.com/shanewho/comfyui-imgutils.git
```

Restart ComfyUI.
