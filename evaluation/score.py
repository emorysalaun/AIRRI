import re
from pathlib import Path
from html.parser import HTMLParser


class OCRHTMLParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def handle_starttag(self, tag, attrs):
        if tag in {"table", "tr", "td", "th", "p", "div", "br"}:
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in {"table", "tr", "td", "th", "p", "div"}:
            self.parts.append(" ")

    def get_text(self):
        return "".join(self.parts)


def strip_ocr_markup(text: str) -> str:
    """
    Remove structural HTML and Markdown formatting
    while preserving extracted text.
    """

    # Remove HTML document formatting.
    if re.search(r"</?(?:table|tr|td|th|div|p|br)\b", text, re.I):
        parser = OCRHTMLParser()
        parser.feed(text)
        parser.close()
        text = parser.get_text()

    # Remove Markdown heading markers.
    text = re.sub(r"(?m)^[ \t]*#{1,6}[ \t]+", "", text)

    # Remove Markdown bold formatting.
    text = re.sub(r"\*\*(.+?)\*\*", r"\1", text)
    text = re.sub(r"__(.+?)__", r"\1", text)

    return text


def levenshtein(a, b) -> int:
    dp = list(range(len(b) + 1))

    for i, ca in enumerate(a, 1):
        new_dp = [i]

        for j, cb in enumerate(b, 1):
            cost = 0 if ca == cb else 1

            new_dp.append(min(
                dp[j] + 1,
                new_dp[j - 1] + 1,
                dp[j - 1] + cost
            ))

        dp = new_dp

    return dp[-1]


def tokenize_words(
    text: str,
    ignore_case: bool = True
) -> list[str]:

    if ignore_case:
        text = text.lower()

    return re.findall(r"\S+", text)


def normalize_text(
    text: str,
    ignore_case: bool = True
) -> str:

    cleaned = re.sub(r"\s+", "", text)

    if ignore_case:
        cleaned = cleaned.lower()

    return cleaned


def evaluate_text_pair(
    predicted: str,
    ground_truth: str,
    ignore_case: bool = True,
    strip_markup: bool = False
) -> float:
    """
    Calculate Character Error Rate (CER) as a percentage.
    """

    if strip_markup:
        predicted = strip_ocr_markup(predicted)

    pred_clean = normalize_text(
        predicted,
        ignore_case=ignore_case
    )

    gt_clean = normalize_text(
        ground_truth,
        ignore_case=ignore_case
    )

    if not gt_clean:
        return 0.0 if not pred_clean else float("inf")

    dist = levenshtein(gt_clean, pred_clean)

    cer = (dist / len(gt_clean)) * 100

    return cer


def evaluate_text_pair_wer(
    predicted: str,
    ground_truth: str,
    ignore_case: bool = True,
    strip_markup: bool = False
) -> float:
    """
    Calculate Word Error Rate (WER) as a percentage.
    """

    if strip_markup:
        predicted = strip_ocr_markup(predicted)

    pred_tokens = tokenize_words(predicted, ignore_case)
    gt_tokens = tokenize_words(ground_truth, ignore_case)

    if not gt_tokens:
        return 0.0 if not pred_tokens else float("inf")

    dist = levenshtein(gt_tokens, pred_tokens)

    wer = (dist / len(gt_tokens)) * 100

    return wer


def evaluate_ocr_folder(
    results_dir,
    ground_truth,
    ignore_case: bool = True,
    strip_markup: bool = False
):
    """
    Single-ground-truth version.

    Returns:
        {filename: CER_percent}
    """

    results_dir = Path(results_dir)
    scores = {}

    for txt_file in results_dir.glob("*.txt"):
        ocr_output = txt_file.read_text(encoding="utf-8")

        scores[txt_file.name] = evaluate_text_pair(
            ocr_output,
            ground_truth,
            ignore_case=ignore_case,
            strip_markup=strip_markup
        )

    return scores


def evaluate_ocr_folder_with_manifest(
    results_dir,
    manifest,
    ignore_case: bool = True,
    strip_markup: bool = False
):
    """
    Calculate CER using individual ground-truth entries
    from the manifest.

    Returns:
        {txt_filename: CER_percent}
    """

    results_dir = Path(results_dir)
    scores = {}

    for item in manifest:
        image_name = item["image_name"]
        ground_truth = item["ground_truth"]

        txt_name = Path(image_name).with_suffix(".txt").name
        txt_path = results_dir / txt_name

        if not txt_path.exists():
            continue

        ocr_output = txt_path.read_text(encoding="utf-8")

        scores[txt_name] = evaluate_text_pair(
            ocr_output,
            ground_truth,
            ignore_case=ignore_case,
            strip_markup=strip_markup
        )

    return scores


def evaluate_ocr_folder_with_manifest_wer(
    results_dir,
    manifest,
    ignore_case: bool = True,
    strip_markup: bool = False
):
    """
    Calculate WER using individual ground-truth entries
    from the manifest.

    Returns:
        {txt_filename: WER_percent}
    """

    results_dir = Path(results_dir)
    scores = {}

    for item in manifest:
        image_name = item["image_name"]
        ground_truth = item["ground_truth"]

        txt_name = Path(image_name).with_suffix(".txt").name
        txt_path = results_dir / txt_name

        if not txt_path.exists():
            continue

        ocr_output = txt_path.read_text(encoding="utf-8")

        scores[txt_name] = evaluate_text_pair_wer(
            ocr_output,
            ground_truth,
            ignore_case=ignore_case,
            strip_markup=strip_markup
        )

    return scores