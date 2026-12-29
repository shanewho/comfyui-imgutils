import os

import folder_paths


class UploadImagesToFolder:
    """Drop, paste or browse for images and store them in input/<folder>.

    The uploading happens in the browser (see web/upload_to_folder.js) through
    core's /upload/image route, as soon as files are added. Running the node
    only outputs the folder's path.
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "folder": ("STRING", {
                    "default": "",
                    "placeholder": "e.g. test1",
                    # The browser needs the value at upload time, so it can't come from a link.
                    "socketless": True,
                    "tooltip": "Folder inside ComfyUI's input directory. Created if it doesn't exist.",
                }),
            },
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("folder_path",)
    FUNCTION = "get_folder_path"
    CATEGORY = "image"
    DESCRIPTION = "Drag and drop, paste or browse for multiple images to put them in a folder inside ComfyUI's input directory."

    def get_folder_path(self, folder):
        folder = folder.strip().strip("/\\")
        if not folder:
            raise ValueError("Enter a folder name.")
        input_dir = os.path.abspath(folder_paths.get_input_directory())
        path = os.path.abspath(os.path.join(input_dir, folder))
        if os.path.commonpath((input_dir, path)) != input_dir:
            raise ValueError("The folder must be inside ComfyUI's input directory.")
        return (path,)


NODE_CLASS_MAPPINGS = {
    "UploadImagesToFolder": UploadImagesToFolder,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "UploadImagesToFolder": "Upload Images to Folder",
}
