from pathlib import Path
from typing import Optional

from paddleocr import PaddleOCRVL


IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".webp"}

# Visual regions with no transcription comparable to the other OCR engines.
_SKIP_LABELS = {
    "image",
    "header_image",
    "footer_image",
    "chart",
    "seal",
}


def get_render_images(input_dir: Path) -> list[Path]:
    return sorted(
        [
            p for p in input_dir.iterdir()
            if p.is_file() and p.suffix.lower() in IMAGE_EXTENSIONS
        ]
    )


def clear_txt_outputs(output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)

    for f in output_dir.glob("*.txt"):
        f.unlink()


def _as_dict(value) -> dict:
    if isinstance(value, dict):
        return value

    payload = getattr(value, "json", None)
    if callable(payload):
        payload = payload()

    if isinstance(payload, dict):
        return payload

    return {}


def extract_plain_text(result) -> str:
    """
    Pull reading-order block text from a PaddleOCR-VL result.

    block_content is plain text when format_block_content is False, which
    matches the text the other engines write for CER/WER scoring.
    """
    payload = _as_dict(result)
    nested = payload.get("res")
    data = nested if isinstance(nested, dict) else payload

    parts = []
    for block in data.get("parsing_res_list") or []:
        block = block if isinstance(block, dict) else _as_dict(block)
        label = str(block.get("block_label") or block.get("label") or "")
        if label in _SKIP_LABELS:
            continue

        content = block.get("block_content")
        if content is None:
            content = block.get("content") or ""

        content = str(content).strip()
        if content:
            parts.append(content)

    if parts:
        return "\n".join(parts)

    markdown = getattr(result, "markdown", None)
    if callable(markdown):
        markdown = markdown()

    if isinstance(markdown, dict):
        text = markdown.get("markdown_texts") or markdown.get("text") or ""
        if isinstance(text, list):
            text = "\n".join(str(item) for item in text)
        return str(text).strip()

    return ""


def _cuda_runtime_usable() -> bool:
    """True only when this Paddle build can actually run on the installed GPU."""
    try:
        import paddle
    except Exception:
        return False

    if not paddle.device.is_compiled_with_cuda():
        return False

    try:
        if paddle.device.cuda.device_count() < 1:
            return False
        paddle.device.cuda.get_device_capability()
    except Exception:
        return False

    return True


def _install_safe_gpu_capability_probe() -> None:
    """
    PaddleOCR-VL asks for the GPU compute capability while building the
    vision tower. That call raises when the NVIDIA driver is older than
    Paddle's CUDA runtime, even if inference is going to run on CPU.
    """
    import sys

    import paddlex.utils.env as env

    original = env.get_gpu_compute_capability
    if getattr(original, "_airri_safe", False):
        return

    def safe_get_gpu_compute_capability():
        try:
            return original()
        except Exception:
            return None

    safe_get_gpu_compute_capability._airri_safe = True
    env.get_gpu_compute_capability = safe_get_gpu_compute_capability

    siglip = sys.modules.get(
        "paddlex.inference.models.doc_vlm.modeling.paddleocr_vl._siglip"
    )
    if siglip is not None:
        siglip.get_gpu_compute_capability = safe_get_gpu_compute_capability


def _resolve_device(device: Optional[str]) -> str:
    if device is not None:
        return device

    if _cuda_runtime_usable():
        return "gpu:0"

    print("  CUDA driver is older than Paddle's CUDA runtime. Using CPU.")
    return "cpu"


def run_paddleocrvl_folder(
    input_dir: Path | str,
    output_dir: Path | str,
    device: Optional[str] = None,
    pipeline_version: Optional[str] = None,
    engine: Optional[str] = None,
) -> int:
    """
    Runs PaddleOCR-VL on all images in input_dir and writes one .txt file
    per image into output_dir.

    Returns:
        Number of images processed.
    """
    input_dir = Path(input_dir)
    output_dir = Path(output_dir)
    clear_txt_outputs(output_dir)

    _install_safe_gpu_capability_probe()
    device = _resolve_device(device)
    print(f"  Using device: {device}")

    init_kwargs = {
        "format_block_content": False,
        "device": device,
    }
    if pipeline_version is not None:
        init_kwargs["pipeline_version"] = pipeline_version
    if engine is not None:
        init_kwargs["engine"] = engine

    pipeline = PaddleOCRVL(**init_kwargs)

    render_images = get_render_images(input_dir)
    count = 0

    for image_path in render_images:
        print(f"  • {image_path.name}")

        try:
            pages = []
            for result in pipeline.predict(str(image_path)):
                text = extract_plain_text(result)
                if text:
                    pages.append(text)

            text = "\n".join(pages)
        except Exception as e:
            text = ""
            print(f"    Error on {image_path.name}: {e}")

        output_file = output_dir / f"{image_path.stem}.txt"
        output_file.write_text(text, encoding="utf-8")
        count += 1

    return count
