"""
Inference module used by the Django backend (backend/crops/grading.py).

Supports three models seamlessly:
  - MobileNetV2     (models/mobilenetv2_plantvillage.pt): 38 PlantVillage leaf-disease classes
  - ResNet50        (models/resnet50_full_freshness.pth): 26 fruit/vegetable freshness classes
  - EfficientNet-B0 (models/efficientnet_b0_desi.pth):   Local Desi produce freshness classes

Control via AI_GRADER_MODEL env var: "auto" (default), "mobilenetv2", "resnet50", or "efficientnet_b0".
"""
import argparse
import io
import json
import os
import threading
from pathlib import Path

import torch
from PIL import Image, UnidentifiedImageError

from .data import eval_transform, load_rgb
from .grade_mapping import grade_for
from .model import build_model

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
MIN_SIDE = 64
MAX_PIXELS = 50_000_000  # ~50 megapixels; anything larger is refused
MODELS_DIR = Path(__file__).resolve().parent.parent / "models"


class InvalidImageError(ValueError):
    """The input is not an image this module accepts."""


class MobileNetLeafGrader:
    def __init__(self, model_path, device: str = "cpu"):
        model_path = Path(model_path)
        if not model_path.is_file():
            raise FileNotFoundError(f"Model file not found: {model_path}")

        checkpoint = torch.load(model_path, map_location=device, weights_only=True)
        for key in ("state_dict", "class_names", "model_version"):
            if key not in checkpoint:
                raise ValueError(f"Checkpoint is missing '{key}'. Was it saved by agritech_ai.train?")

        self.class_names = list(checkpoint["class_names"])
        self.model_version = str(checkpoint["model_version"])
        self.device = torch.device(device)
        self.model = build_model(len(self.class_names), pretrained=False)
        self.model.load_state_dict(checkpoint["state_dict"])
        self.model.to(self.device).eval()
        self.transform = eval_transform()
        self._lock = threading.Lock()

    @torch.inference_mode()
    def predict_image(self, image: Image.Image) -> dict:
        batch = self.transform(image).unsqueeze(0).to(self.device)
        with self._lock:
            logits = self.model(batch)
        probabilities = torch.softmax(logits, dim=1)[0]
        confidence, index = torch.max(probabilities, dim=0)
        predicted_class = self.class_names[int(index)]
        confidence = round(float(confidence), 4)
        return {
            "predicted_class": predicted_class,
            "grade": grade_for(predicted_class, confidence),
            "confidence": confidence,
            "model_version": self.model_version,
        }


class CropGrader:
    def __init__(self, model_path, device: str = "cpu"):
        self.model_path = Path(model_path)
        self.device_str = device
        self.leaf_grader = MobileNetLeafGrader(self.model_path, device=device)
        self.model = self.leaf_grader.model
        self.class_names = self.leaf_grader.class_names
        self.model_version = self.leaf_grader.model_version

        requested_mode = os.environ.get("AI_GRADER_MODEL", "").strip().lower()
        is_default_checkpoint = self.model_path.name == "mobilenetv2_plantvillage.pt"
        if requested_mode:
            self.mode = requested_mode
        elif is_default_checkpoint:
            self.mode = "auto"
        else:
            self.mode = "mobilenetv2"

        self._resnet = None
        self._effnet = None
        self._lock = threading.Lock()

    def _get_resnet(self):
        if self._resnet is None:
            resnet_path = MODELS_DIR / "resnet50_full_freshness.pth"
            if resnet_path.is_file():
                from .resnet50_predictor import ResNet50FreshnessPredictor
                self._resnet = ResNet50FreshnessPredictor(str(resnet_path), device=torch.device(self.device_str))
        return self._resnet

    def _get_effnet(self):
        if self._effnet is None:
            effnet_path = MODELS_DIR / "efficientnet_b0_desi.pth"
            if effnet_path.is_file():
                from .grade_predictor import ProduceGrader
                self._effnet = ProduceGrader(str(effnet_path), device=torch.device(self.device_str))
        return self._effnet

    def _open(self, image_bytes: bytes) -> Image.Image:
        if not image_bytes:
            raise InvalidImageError("Empty file.")
        try:
            with Image.open(io.BytesIO(image_bytes)) as probe:
                image_format, (width, height) = probe.format, probe.size
                probe.verify()
        except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError) as exc:
            raise InvalidImageError(f"Not a readable image: {exc}") from exc
        if image_format not in ALLOWED_FORMATS:
            raise InvalidImageError(f"Unsupported image format '{image_format}'. Use JPEG, PNG or WEBP.")
        if min(width, height) < MIN_SIDE:
            raise InvalidImageError(f"Image is too small ({width}x{height}); minimum side is {MIN_SIDE}px.")
        if width * height > MAX_PIXELS:
            raise InvalidImageError(f"Image is too large ({width}x{height}).")
        try:
            return load_rgb(io.BytesIO(image_bytes))
        except OSError as exc:
            raise InvalidImageError(f"Not a readable image: {exc}") from exc

    def predict_bytes(self, image_bytes: bytes) -> dict:
        image = self._open(image_bytes)

        if self.mode == "resnet50":
            resnet = self._get_resnet()
            if resnet is None:
                raise FileNotFoundError(f"ResNet50 model not found in {MODELS_DIR}")
            with self._lock:
                return resnet.predict_bytes(image_bytes)

        if self.mode in ("efficientnet_b0", "efficientnet", "desi"):
            effnet = self._get_effnet()
            if effnet is None:
                raise FileNotFoundError(f"EfficientNet-B0 model not found in {MODELS_DIR}")
            with self._lock:
                return effnet.predict_bytes(image_bytes)

        leaf_result = self.leaf_grader.predict_image(image)
        if self.mode == "mobilenetv2" or leaf_result["confidence"] >= 0.85:
            return leaf_result

        # Auto-fallback for whole fruits/vegetables: pick highest-confidence model
        candidates = [leaf_result]
        with self._lock:
            resnet = self._get_resnet()
            if resnet is not None:
                candidates.append(resnet.predict_bytes(image_bytes))
            effnet = self._get_effnet()
            if effnet is not None:
                candidates.append(effnet.predict_bytes(image_bytes))

        return max(candidates, key=lambda item: item["confidence"])

    def predict_path(self, path) -> dict:
        return self.predict_bytes(Path(path).read_bytes())


def main():
    parser = argparse.ArgumentParser(description="Grade one or more crop/leaf photos.")
    parser.add_argument("--model", default="models/mobilenetv2_plantvillage.pt")
    parser.add_argument("images", nargs="+")
    args = parser.parse_args()
    grader = CropGrader(args.model)
    for image in args.images:
        try:
            print(image, json.dumps(grader.predict_path(image)))
        except (InvalidImageError, FileNotFoundError) as exc:
            print(image, "ERROR:", exc)


if __name__ == "__main__":
    main()
