from . import preview_scrubber, upload_to_folder

NODE_CLASS_MAPPINGS = {
    **preview_scrubber.NODE_CLASS_MAPPINGS,
    **upload_to_folder.NODE_CLASS_MAPPINGS,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    **preview_scrubber.NODE_DISPLAY_NAME_MAPPINGS,
    **upload_to_folder.NODE_DISPLAY_NAME_MAPPINGS,
}

WEB_DIRECTORY = "./web"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
