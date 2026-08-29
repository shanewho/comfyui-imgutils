import json
import os
import random
import shutil

import numpy as np
from aiohttp import web
from PIL import Image
from PIL.PngImagePlugin import PngInfo

import folder_paths
from comfy.cli_args import args
from server import PromptServer


class PreviewImageScrubber:
    """Preview a single image or an image batch one frame at a time.

    Saves frames the same way core PreviewImage does, but returns them under
    a UI key other than "images". Both ComfyUI's legacy canvas carousel and
    the newer Vue node-card media grid auto-render their own multi-frame
    preview specifically when a node's output has an "images" field — using
    a different key keeps both of those from appearing, leaving only our own
    single-frame scrubber widget (see web/preview_image_scrubber.js).
    """

    def __init__(self):
        self.output_dir = folder_paths.get_temp_directory()
        self.type = "temp"
        self.prefix_append = "_temp_" + "".join(random.choice("abcdefghijklmnopqrstupvxyz") for _ in range(5))
        self.compress_level = 1

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {"images": ("IMAGE", {"tooltip": "The image or image batch to preview."})},
            "hidden": {"prompt": "PROMPT", "extra_pnginfo": "EXTRA_PNGINFO"},
        }

    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("images",)
    FUNCTION = "preview_images"
    OUTPUT_NODE = True
    CATEGORY = "image"
    DESCRIPTION = "Preview a single image or an image batch one frame at a time, without rendering every frame on the node."

    def preview_images(self, images, prompt=None, extra_pnginfo=None):
        full_output_folder, filename, counter, subfolder, _ = folder_paths.get_save_image_path(
            "imgutils_preview" + self.prefix_append, self.output_dir, images[0].shape[1], images[0].shape[0]
        )
        results = []
        for image in images:
            i = 255.0 * image.cpu().numpy()
            img = Image.fromarray(np.clip(i, 0, 255).astype(np.uint8))
            metadata = None
            if not args.disable_metadata:
                metadata = PngInfo()
                if prompt is not None:
                    metadata.add_text("prompt", json.dumps(prompt))
                if extra_pnginfo is not None:
                    for key in extra_pnginfo:
                        metadata.add_text(key, json.dumps(extra_pnginfo[key]))

            file = f"{filename}_{counter:05}_.png"
            img.save(os.path.join(full_output_folder, file), pnginfo=metadata, compress_level=self.compress_level)
            results.append({"filename": file, "subfolder": subfolder, "type": self.type})
            counter += 1

        return {"ui": {"imgutils_frames": results}, "result": (images,)}


NODE_CLASS_MAPPINGS = {
    "PreviewImageScrubber": PreviewImageScrubber,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "PreviewImageScrubber": "Preview Image (Scrub)",
}


@PromptServer.instance.routes.post("/imgutils/promote_frame")
async def imgutils_promote_frame(request):
    """Copy a previewed (temp, deleted-on-restart) frame into the output
    directory so the "Open" button's tab points at something that survives
    a ComfyUI restart, instead of a temp file that may already be gone.
    """
    data = await request.json()
    filename = data.get("filename", "")
    subfolder = data.get("subfolder", "") or ""
    src_type = data.get("type", "temp")

    # Same validation core's /view route uses: reject path traversal and
    # confirm the resolved subfolder still lives under the claimed type's dir.
    if not filename or os.path.basename(filename) != filename:
        return web.json_response({"error": "invalid filename"}, status=400)

    src_dir = folder_paths.get_directory_by_type(src_type)
    if src_dir is None:
        return web.json_response({"error": "invalid type"}, status=400)

    full_src_dir = os.path.join(src_dir, subfolder)
    if os.path.commonpath((os.path.abspath(full_src_dir), src_dir)) != src_dir:
        return web.json_response({"error": "invalid subfolder"}, status=403)

    src_path = os.path.join(full_src_dir, filename)
    if not os.path.isfile(src_path):
        return web.json_response({"error": "not found"}, status=404)

    output_dir = folder_paths.get_output_directory()
    os.makedirs(output_dir, exist_ok=True)

    base, ext = os.path.splitext(filename)
    dest_name = filename
    counter = 1
    while os.path.exists(os.path.join(output_dir, dest_name)):
        dest_name = f"{base}_{counter:03}{ext}"
        counter += 1

    shutil.copyfile(src_path, os.path.join(output_dir, dest_name))

    return web.json_response({"filename": dest_name, "subfolder": "", "type": "output"})
