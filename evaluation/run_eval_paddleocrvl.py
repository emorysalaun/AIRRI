from pathlib import Path
import json
import warnings
import csv
import time
import argparse

from score import evaluate_ocr_folder_with_manifest
from score import evaluate_ocr_folder_with_manifest_wer
from score import strip_ocr_markup


warnings.filterwarnings("ignore")

BASE_DIR = Path(__file__).resolve().parent

DATA_DIR = BASE_DIR / "data"
RENDERS_DIR = DATA_DIR / "renders"
MANIFEST_PATH = DATA_DIR / "manifest.json"

RESULTS_DIR = BASE_DIR / "results"

PADDLEOCRVL_RESULTS_DIR = RESULTS_DIR / "paddleocrvl"
CSV_PATH = RESULTS_DIR / "results_paddleocrvl.csv"

ENGINE_NAME = "PaddleOCR-VL"


def append_result(image_name: str, model: str, error_rate: float):
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)

    file_exists = CSV_PATH.exists()

    with open(CSV_PATH, "a", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)

        if not file_exists:
            writer.writerow(["image_name", "model", "error_rate"])

        writer.writerow([
            image_name,
            model,
            round(error_rate, 4)
        ])


def load_manifest(manifest_path: Path) -> list[dict]:
    with manifest_path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    if not isinstance(data, list):
        raise ValueError("manifest.json must contain a list of entries")

    for item in data:
        if "image_name" not in item or "ground_truth" not in item:
            raise ValueError(
                "Each manifest entry must have "
                "'image_name' and 'ground_truth'"
            )

    return data


def print_engine_results(
    results_dir: Path,
    cer_scores: dict[str, float],
    wer_scores: dict[str, float],
    engine_name: str
) -> None:

    print(f"\n--- {engine_name} Results ---")

    if not cer_scores:
        print("No results found.")
        return

    split = calculate_split_averages(cer_scores, wer_scores)

    clean_cer_values = split["clean_cer"]
    dirty_cer_values = split["dirty_cer"]

    clean_wer_values = split["clean_wer"]
    dirty_wer_values = split["dirty_wer"]

    for name in cer_scores:
        cer = cer_scores[name]
        wer = wer_scores[name]

        text_path = results_dir / name

        if text_path.exists():
            raw_text = text_path.read_text(encoding="utf-8")
            text = strip_ocr_markup(raw_text)
        else:
            text = "[Missing OCR output file]"

        print(f"\n{name}")
        print("-" * 60)
        print(text)
        print(f"\nCER → {cer:.2f}%")
        print(f"WER → {wer:.2f}%\n")

        append_result(name, engine_name + "_CER", cer)
        append_result(name, engine_name + "_WER", wer)

    print("\nSummary")
    print("-" * 39)

    # Lower error rates are better.
    best_file = min(cer_scores, key=cer_scores.get)
    worst_file = max(cer_scores, key=cer_scores.get)

    print(f"Images evaluated : {len(cer_scores)}")

    if clean_cer_values:
        print(
            f"\nClean Average CER : "
            f"{sum(clean_cer_values) / len(clean_cer_values):.2f}%"
        )
        print(
            f"Clean Average WER : "
            f"{sum(clean_wer_values) / len(clean_wer_values):.2f}%"
        )

    if dirty_cer_values:
        print(
            f"\nDirty Average CER : "
            f"{sum(dirty_cer_values) / len(dirty_cer_values):.2f}%"
        )
        print(
            f"Dirty Average WER : "
            f"{sum(dirty_wer_values) / len(dirty_wer_values):.2f}%"
        )

    if clean_cer_values and dirty_cer_values:
        clean_avg_cer = sum(clean_cer_values) / len(clean_cer_values)
        dirty_avg_cer = sum(dirty_cer_values) / len(dirty_cer_values)

        clean_avg_wer = sum(clean_wer_values) / len(clean_wer_values)
        dirty_avg_wer = sum(dirty_wer_values) / len(dirty_wer_values)

        print(f"\nCER Increase : {dirty_avg_cer - clean_avg_cer:+.2f} pp")
        print(f"WER Increase : {dirty_avg_wer - clean_avg_wer:+.2f} pp")

    print(
        f"\nBest CER result  : "
        f"{best_file} ({cer_scores[best_file]:.2f}%)"
    )

    print(
        f"Worst CER result : "
        f"{worst_file} ({cer_scores[worst_file]:.2f}%)"
    )


def calculate_split_averages(
    cer_scores: dict[str, float],
    wer_scores: dict[str, float],
):
    clean_cer = []
    dirty_cer = []

    clean_wer = []
    dirty_wer = []

    for name in cer_scores:
        cer = cer_scores[name]
        wer = wer_scores[name]

        if "dirty" in name.lower():
            dirty_cer.append(cer)
            dirty_wer.append(wer)

        elif "clean" in name.lower():
            clean_cer.append(cer)
            clean_wer.append(wer)

        else:
            print(
                "Filenames MUST include clean/dirty in the title. "
                f"Neither detected: {name}"
            )

    return {
        "clean_cer": clean_cer,
        "dirty_cer": dirty_cer,
        "clean_wer": clean_wer,
        "dirty_wer": dirty_wer,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="AIRRI PaddleOCR-VL Evaluation"
    )

    parser.add_argument(
        "--score-only",
        action="store_true",
        help="Skip OCR inference and score existing text files."
    )

    args = parser.parse_args()

    manifest = load_manifest(MANIFEST_PATH)

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    PADDLEOCRVL_RESULTS_DIR.mkdir(parents=True, exist_ok=True)

    pipeline_start = time.perf_counter()

    print("\n=== AIRRI PaddleOCR-VL Evaluation ===\n")

    # --------------------------------------------------
    # Step 1: PaddleOCR-VL inference
    # --------------------------------------------------

    if not args.score_only:

        # Import only when inference is required.
        from engines.paddleocrvl_engine import run_paddleocrvl_folder

        print("[1/2] PaddleOCR-VL Inference")

        start = time.perf_counter()

        paddleocrvl_count = run_paddleocrvl_folder(
            input_dir=RENDERS_DIR,
            output_dir=PADDLEOCRVL_RESULTS_DIR,
        )

        elapsed = time.perf_counter() - start

        print(f"  Done   ({paddleocrvl_count} images)")
        print(f"  Time   ({elapsed:.2f} seconds)\n")

    else:
        print("[1/2] PaddleOCR-VL Inference — Skipped")
        print("  Using existing OCR output files.\n")

    # --------------------------------------------------
    # Step 2: CER and WER evaluation
    # --------------------------------------------------

    print("[2/2] PaddleOCR-VL Evaluation (CER + WER)")

    start = time.perf_counter()

    paddleocrvl_cer = evaluate_ocr_folder_with_manifest(
        PADDLEOCRVL_RESULTS_DIR,
        manifest,
        strip_markup=True
    )

    paddleocrvl_wer = evaluate_ocr_folder_with_manifest_wer(
        PADDLEOCRVL_RESULTS_DIR,
        manifest,
        strip_markup=True
    )

    elapsed = time.perf_counter() - start

    # Check for missing OCR results.
    expected_files = {
        Path(item["image_name"]).with_suffix(".txt").name
        for item in manifest
    }

    missing_files = expected_files - set(paddleocrvl_cer)

    if missing_files:
        print("\nWARNING: Missing OCR output files:")

        for name in sorted(missing_files):
            print(f"  {name}")

    if not paddleocrvl_cer:
        print("\nNo OCR outputs available for evaluation.")
        return

    # Remove previous PaddleOCR-VL scores to prevent duplicates.
    if CSV_PATH.exists():
        CSV_PATH.unlink()

    print_engine_results(
        PADDLEOCRVL_RESULTS_DIR,
        paddleocrvl_cer,
        paddleocrvl_wer,
        ENGINE_NAME
    )

    print(f"\n  Scoring Time: {elapsed:.2f} seconds")

    total_elapsed = time.perf_counter() - pipeline_start

    print(f"\nResults saved to: {CSV_PATH}")
    print(f"Total Pipeline Time: {total_elapsed:.2f} seconds")
    print("\nPipeline complete.\n")


if __name__ == "__main__":
    main()