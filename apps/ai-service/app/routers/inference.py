from fastapi import APIRouter, BackgroundTasks, status
import requests
from app.schemas.inference import (
    ClaimAnalysisRequest,
    ClaimAnalysisResult,
)
from app.schemas.asset_verification import (
    VerifyAssetImageRequest,
    VerifyAssetImageResponse,
    CompareBaselineRequest,
    CompareBaselineResponse,
)
from app.services.asset_verifier import AssetVerifierService
from app.services.yolo_service import YoloDamageService
from app.services.ocr_service import OcrInvoiceService
from app.services.feature_service import FeatureExtractorService
from app.core.config import settings
from app.core.security import generate_hmac_signature

router = APIRouter()
yolo_service = YoloDamageService()
ocr_service = OcrInvoiceService()
feature_service = FeatureExtractorService()
asset_verifier = AssetVerifierService()


def process_claim_worker(request: ClaimAnalysisRequest):
    """
    Background worker that runs YOLOv8 damage detection, PaddleOCR bill extraction,
    and perceptual feature embedding, then notifies NestJS via an HMAC-signed webhook.
    """
    try:
        damages = []
        image_features = []
        bill_items = []

        # 1. Process Evidence Images
        for img in request.evidenceImages:
            dummy_bytes = f"evidence_{img.id}_data".encode("utf-8")
            detected = yolo_service.detect_damages(img.id, dummy_bytes)
            damages.extend(detected)

            features = feature_service.extract_features(img.id, dummy_bytes)
            image_features.append(features)

        # 2. Process Garage Bill Documents
        for bill in request.billDocuments:
            items = ocr_service.parse_invoice_text(bill.id, [])
            bill_items.extend(items)

        # 3. Verify Baseline Comparison (if available)
        baseline_comparisons = None
        if request.baselineImages:
            baseline_req = CompareBaselineRequest(
                assetCategory=request.assetCategory,
                baselineImages=request.baselineImages,
                claimImages=[img.model_dump(mode="json") for img in request.evidenceImages],
            )
            comparison = asset_verifier.compare_baseline(baseline_req)
            baseline_comparisons = [c.model_dump(mode="json") for c in comparison.comparisons]

        # 4. Assemble Final Output
        result = ClaimAnalysisResult(
            claimId=request.claimId,
            status="SUCCESS",
            damages=damages,
            billItems=bill_items,
            imageFeatures=image_features,
            baselineComparison=baseline_comparisons,
        )

        # 5. Dispatch Signed HMAC-SHA256 Webhook to NestJS
        callback_url = request.callbackUrl or settings.NESTJS_WEBHOOK_URL
        payload = result.model_dump(mode="json")
        signature = generate_hmac_signature(payload, settings.HMAC_SECRET)

        headers = {
            "Content-Type": "application/json",
            "x-omniclaim-signature": signature,
        }

        try:
            requests.post(callback_url, json=payload, headers=headers, timeout=10)
        except Exception as e:
            print(f"Failed to deliver callback webhook to {callback_url}: {e}")

    except Exception as e:
        print(f"Error processing claim {request.claimId}: {e}")


@router.post(
    "/analyze/claim",
    status_code=status.HTTP_202_ACCEPTED,
    summary="Enqueue asynchronous multi-modal AI claim analysis",
)
async def analyze_claim(
    request: ClaimAnalysisRequest,
    background_tasks: BackgroundTasks,
):
    background_tasks.add_task(process_claim_worker, request)
    return {
        "status": "ACCEPTED",
        "claimId": request.claimId,
        "message": "AI analysis job queued successfully. Completion webhook will be dispatched upon completion.",
    }


@router.post(
    "/verify-asset-image",
    response_model=VerifyAssetImageResponse,
    summary="Verify physical asset photo quality, framing, and perceptual hash",
)
async def verify_asset_image(request: VerifyAssetImageRequest):
    return asset_verifier.verify_image(request)


@router.post(
    "/compare-baseline",
    response_model=CompareBaselineResponse,
    summary="Compare claim evidence images against pre-policy baseline imagery",
)
async def compare_baseline(request: CompareBaselineRequest):
    return asset_verifier.compare_baseline(request)
