import nodes


class PreviewImageScrubber(nodes.PreviewImage):
    """Like core PreviewImage, but the frontend renders one frame at a time
    with prev/next/open controls instead of drawing every frame on the node.
    Keeps the UI responsive when previewing large image batches or video clips.
    """

    CATEGORY = "image"
    DESCRIPTION = "Preview a single image or an image batch one frame at a time, without rendering every frame on the node."


NODE_CLASS_MAPPINGS = {
    "PreviewImageScrubber": PreviewImageScrubber,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "PreviewImageScrubber": "Preview Image (Scrub)",
}
