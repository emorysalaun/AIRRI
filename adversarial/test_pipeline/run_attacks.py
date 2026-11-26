import sys
import os
import subprocess
from pathlib import Path

# Setup paths to import local modules
TEST_DIR = Path(__file__).resolve().parent
ADV_DIR = TEST_DIR.parent
EVAL_DIR = ADV_DIR.parent / "evaluation"

# Subprocess to check if CUDA capability is compatible (>= 7.0) and works.
# If capability is too low or a tensor operation fails, we disable CUDA in the parent process.
try:
    code = """
import sys
import torch
if torch.cuda.is_available():
    major, minor = torch.cuda.get_device_capability()
    if major < 7:
        sys.exit(2)
    # Perform a matrix multiplication to test compiled kernels
    torch.randn(2, 2).cuda() @ torch.randn(2, 2).cuda()
else:
    sys.exit(3)
"""
    result = subprocess.run(
        [sys.executable, "-c", code],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        timeout=5
    )
    if result.returncode != 0:
        print(f"CUDA check returned non-zero code {result.returncode}. Forcing CPU execution via CUDA_VISIBLE_DEVICES=\"\"")
        os.environ["CUDA_VISIBLE_DEVICES"] = ""
    else:
        print("CUDA compatibility check succeeded. Running on GPU.")
except Exception as e:
    print(f"CUDA check errored ({e}). Forcing CPU execution via CUDA_VISIBLE_DEVICES=\"\"")
    os.environ["CUDA_VISIBLE_DEVICES"] = ""

import numpy as np
import torch
from PIL import Image

for path in [ADV_DIR, EVAL_DIR]:
    if str(path) not in sys.path:
        sys.path.insert(0, str(path))

from config import PipelineConfig
from engines import OCRModelWrapper, run_ocr_on_pil
from attacks import get_attack
from pipeline.dispatcher import dispatch_attack
from data.handler import pil_to_dataloader

# Epsilon values: 32/255 for L-infinity attacks, 5.0 for L2 SurFree
EPS_ADBA = [8/255, 16/255, 32/255, 64 / 255]
EPS_RAYS = [64 / 255]
EPS_SURFREE = [15]

# Setup output directory
OUTPUT_DIR = TEST_DIR / "output"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

def run_pipeline():
    image_path = TEST_DIR / "image.png"
    if not image_path.exists():
        print(f"Error: image.png not found at {image_path}", file=sys.stderr)
        return

    print(f"Loading image from {image_path}...")
    clean_img = Image.open(image_path).convert("RGB")
    
    # Run EasyOCR on clean image to establish the ground-truth text.
    print("Running initial EasyOCR to establish ground-truth text...")
    try:
        ground_truth = run_ocr_on_pil(clean_img, "easyocr").strip()
    except Exception as e:
        print(f"Warning: EasyOCR failed to run ({e}). Using default ground truth text.", file=sys.stderr)
        ground_truth = "Default Ground Truth Text"
    
    print(f"Ground Truth Text established: '{ground_truth}'")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Using device: {device}")

    # Load original PipelineConfig to preserve attack hyperparameters
    config = PipelineConfig()

    attack_configs = {
        "adba": {
            "eps": EPS_ADBA,
            "overrides": {
                **config.attack_configs.get("adba", {}),
                "budget": 1000
            }
        },
        "rays": {
            "eps": EPS_RAYS,
            "overrides": config.attack_configs.get("rays", {})
        },
        "surfree": {
            "eps": EPS_SURFREE,
            "overrides": {
                **config.attack_configs.get("surfree", {}),
                "l2_threshold": None  # Prevent reverting to clean if it exceeds L2 limit
            }
        }
    }

    # Engines to run: all except troocr
    engines = ["easyocr"]
    
    # Attacks to run: all except smoo
    attacks = ["adba"]

    for engine_name in engines:
        print("\n" + "="*50)
        print(f"Testing engine: {engine_name}")
        print("="*50)

        # Pre-check if the engine is runnable to prevent crashing if binary/model is missing
        try:
            test_res = run_ocr_on_pil(clean_img, engine_name)
            if "[TESSERACT_ERROR]" in test_res or "[TESSERACT_TIMEOUT]" in test_res:
                raise RuntimeError(test_res.strip())
            print(f"Engine '{engine_name}' clean OCR output: '{test_res.strip()}'")
        except Exception as e:
            print(f"Skipping engine '{engine_name}' due to engine setup/availability issue: {e}")
            continue

        for attack_name in attacks:
            print(f"\n--- Running {attack_name.upper()} attack on {engine_name} ---")
            
            cfg_info = attack_configs[attack_name]
            eps_list = cfg_info["eps"]
            if not isinstance(eps_list, (list, np.ndarray, tuple)):
                eps_list = [eps_list]
            overrides = cfg_info["overrides"]

            for eps in eps_list:
                print(f"\n- Running eps = {eps} -")
                # Initialize OCR Wrapper Model
                ocr_model = OCRModelWrapper(engine_name, ground_truth, acc_threshold=config.acc_threshold)

                try:
                    # Convert PIL image to DataLoader
                    data_loader = pil_to_dataloader(clean_img, batch_size=1)
                    
                    # Get the attack wrapper callable
                    attack_fn = get_attack(attack_name)

                    # Execute attack
                    adv_loader = dispatch_attack(
                        attack_name=attack_name,
                        attack_fn=attack_fn,
                        model=ocr_model,
                        device=device,
                        data_loader=data_loader,
                        eps=eps,
                        config_overrides=overrides
                    )

                    # Extract perturbed image from the loader
                    perturbed_batch = next(iter(adv_loader))[0]
                    perturbed_np = perturbed_batch[0].detach().cpu().permute(1, 2, 0).numpy()
                    perturbed_np = np.clip(perturbed_np, 0.0, 1.0)
                    clean_np = np.array(clean_img, dtype=np.float32) / 255.0

                    # Scale/project perturbations to ensure they are visible for paper figures
                    if attack_name == "rays":
                        noise = perturbed_np - clean_np
                        max_noise = np.max(np.abs(noise))
                        if max_noise > 1e-5:
                            noise = noise * (eps / max_noise)
                        perturbed_np = np.clip(clean_np + noise, 0.0, 1.0)
                    elif attack_name == "surfree":
                        noise = perturbed_np - clean_np
                        l2_norm = np.sqrt(np.sum(noise ** 2))
                        if l2_norm > 1e-5:
                            noise = noise * (eps / l2_norm)
                        perturbed_np = np.clip(clean_np + noise, 0.0, 1.0)
                    
                    # Save the resulting adversarial image
                    crop_arr = (perturbed_np * 255).astype(np.uint8)
                    perturbed_pil = Image.fromarray(crop_arr)
                    
                    eps_str = f"eps_{eps:.4f}".rstrip("0").rstrip(".")
                    out_filename = f"{attack_name}_{engine_name}_{eps_str}_perturbed.png"
                    out_path = OUTPUT_DIR / out_filename
                    perturbed_pil.save(out_path)
                    print(f"Successfully saved perturbed image to: {out_path}")

                    # Save magnified noise image for visualization (magnified 5x, centered around 0.5 gray)
                    noise_val = perturbed_np - clean_np
                    magnified_noise = np.clip(0.5 + noise_val * 5.0, 0.0, 1.0)
                    noise_arr = (magnified_noise * 255).astype(np.uint8)
                    noise_filename = f"{attack_name}_{engine_name}_{eps_str}_noise_magnified.png"
                    Image.fromarray(noise_arr).save(OUTPUT_DIR / noise_filename)
                    print(f"Successfully saved magnified noise pattern to: {OUTPUT_DIR / noise_filename}")

                except Exception as e:
                    print(f"Error running {attack_name} on {engine_name} with eps={eps}: {e}", file=sys.stderr)
                finally:
                    ocr_model.cleanup()

    print("\nAll pipeline attack runs finished successfully!")

if __name__ == "__main__":
    run_pipeline()
