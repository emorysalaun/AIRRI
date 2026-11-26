"""Configuration settings for the adversarial pipeline."""

import os
from dataclasses import dataclass, field
from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parent.parent


def _load_env_file(env_path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not env_path.is_file():
        return values
    for raw in env_path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip().strip('"').strip("'")
    return values


_PROJECT_ENV = _load_env_file(_REPO_ROOT / ".env")

try:
    from dotenv import load_dotenv
    load_dotenv(_REPO_ROOT / ".env")
    load_dotenv(Path(__file__).parent / ".env")
except ImportError:
    pass

# Force HuggingFace to use the ENV cache directory before any other module imports it
_cache_dir = os.getenv("LLM_CACHE_DIR")
if _cache_dir:
    os.environ["HF_HOME"] = _cache_dir


@dataclass
class PipelineConfig:
    """Configuration options for adversarial dataset generation and attack execution."""

    attacks: list[str] = field(
        default_factory=lambda: ["smoo", "adba", "rays", "surfree"]
    )
    attack_eps: dict = field(
        default_factory=lambda: {
            "adba": [8 / 255, 16 / 255, 32/255, 64/255],
            "rays": [8 / 255, 16 / 255, 32/255, 64/255],
            "surfree": [3, 5, 15],
            "smoo": [10, 20],
        }
    )
    engines: list[str] = field(
        default_factory=lambda: ["easyocr", "tesseract", "gotocr", "trocr"]
    )

    attack_configs: dict = field(
        default_factory=lambda: {
            "smoo": {
                "iterations": 500,  # 500 gens × pop_size=10 ≈ 5000 queries
                "pc": 0.80,  # crossover: balanced exploration
                "pm": 0.20,  # mutation: diverse pixel candidates
                "pop_size": 10,  # 10 candidates/generation
                "seed": 42,
            },
            "adba": {
                "budget": 10000,  # 10K queries
                "init_dir": 1,  # positive initial direction
                "offspring_n": 10,  # 10 offspring for fine-grained boundary
                "binary_mode": 0,
            },
            "rays": {
                "query_limit": 10000,  # 10K queries
            },
            "surfree": {
                "init": {
                    "steps": 200,  # 200 optimization steps
                    "max_queries": 10000,  # 10K queries for L2 minimization
                },
                "run": {},
            },
        }
    )
    acc_threshold: float = 50.0
    dataset_root: Path = Path(_PROJECT_ENV.get("DATA_DIR", _REPO_ROOT / "dataset"))
    datasets: list[dict] = field(
        default_factory=lambda: [
            {
                "name": "UCONN",
                "manifest": "UCONN/manifest.json",
                "renders": "UCONN/clean_renders",
            },
            {
                "name": "8and12_12",
                "manifest": "8and12/12/manifest.json",
                "renders": "8and12/12/clean_renders",
            },
        ]
    )
    output_dir: Path = Path(_PROJECT_ENV.get("OUTPUT_DIR", Path(__file__).resolve().parent / "output"))

    # LLM-based line selection configuration
    llm_model: str = "Qwen/Qwen3-32B"
    llm_cache_dir: str | None = os.getenv("LLM_CACHE_DIR")

    # Rendering configuration
    render_font_path: str | None = None
    render_font_size: int = 12
    render_wrap_width: int = 90
    render_margin_x: int = 15
    render_margin_top: int = 16
    render_margin_bottom: int = 17
    render_line_padding: int = 5
    render_bg_color: str = "white"
    render_text_color: str = "black"

    @property
    def dataset_manifest_path(self) -> Path:
        """The path to the generated dataset manifest JSON file."""
        return self.output_dir / "dataset_manifest.json"
