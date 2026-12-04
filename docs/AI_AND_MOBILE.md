# AI Perception Microservice & Expo Mobile App Guide

This guide documents the two companion runtime apps in the OmniClaim monorepo: **`apps/ai-service`** (FastAPI Python AI engine) and **`apps/mobile`** (Expo 52 / React Native claimant & field app).

---

## 1. AI Perception Microservice (`apps/ai-service`)

A stateless, asynchronous **FastAPI** service responsible for computer-vision damage detection, invoice OCR parsing, image feature embedding, and pre-claim baseline comparison.

### 1.1 Internal Architecture

```text
apps/ai-service/
├── Dockerfile
├── requirements.txt
├── .env.example
├── app/
│   ├── main.py                      # FastAPI app, CORS, /health, /api/v1 router
│   ├── core/
│   │   ├── config.py                # Pydantic settings (PORT, HMAC_SECRET, NESTJS_WEBHOOK_URL, YOLO_MODEL_PATH)
│   │   └── security.py              # HMAC-SHA256 webhook signature generator
│   ├── routers/
│   │   └── inference.py             # POST /api/v1/analyze/claim + background worker
│   ├── schemas/
│   │   ├── inference.py             # ClaimAnalysisRequest & ClaimAnalysisResult Pydantic models
│   │   └── asset_verification.py    # Baseline & asset verification schemas
│   └── services/
│       ├── yolo_service.py          # YOLOv8 vehicle damage bounding-box & severity detector
│       ├── ocr_service.py           # PaddleOCR repair estimate / bill line-item extractor
│       ├── feature_service.py       # Perceptual feature vector extractor (for pgvector similarity)
│       └── asset_verifier.py        # Pre-policy baseline vs. claim evidence comparator
└── tests/
    └── test_inference.py            # FastAPI inference & HMAC signature pytest suite
```

### 1.2 Processing Flow
1. NestJS dispatches a claim analysis job to `POST http://localhost:8000/api/v1/analyze/claim` with `claimId`, `evidenceImages`, `billDocuments`, optional `baselineImages`, and `callbackUrl`.
2. FastAPI immediately responds `202 Accepted` and runs `process_claim_worker` via `BackgroundTasks`:
   - Runs `YoloDamageService.detect_damages(...)` on each evidence photo.
   - Runs `FeatureExtractorService.extract_features(...)` to produce embeddings for `pgvector` fraud duplicate checks.
   - Runs `OcrInvoiceService.parse_invoice_text(...)` on garage repair estimates.
   - If `baselineImages` are present, runs `AssetVerifierService.compare_baseline(...)`.
3. Serializes `ClaimAnalysisResult`, signs the JSON body with `HMAC-SHA256` using `HMAC_SECRET` (must match `AI_WEBHOOK_SECRET` in `apps/api/.env`), and POSTs it to `NESTJS_WEBHOOK_URL` (`http://localhost:4000/api/v1/webhooks/ai-completion`) with header `x-omniclaim-signature`.

### 1.3 Running & Testing Locally

```bash
cd apps/ai-service
python -m venv .venv
# Windows: .venv\Scripts\activate   |   Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

# Run tests
pytest
```

Or via Docker:

```bash
docker build -t omniclaim-ai-service ./apps/ai-service
docker run -p 8000:8000 --env-file ./apps/ai-service/.env omniclaim-ai-service
```

---

## 2. Expo Mobile Application (`apps/mobile`)

A cross-platform **Expo 52 / React Native 0.76** mobile app designed for policyholders capturing accident evidence on-site and administrators monitoring operations on the go.

### 2.1 Structure & Screens

```text
apps/mobile/
├── App.tsx                                 # Root navigation & MobileStoreProvider
├── app.json                                # Expo manifest & camera/location permissions
├── package.json                            # Expo 52, expo-camera, expo-location, expo-sensors
└── src/
    ├── screens/
    │   ├── LoginScreen.tsx                 # Live /api/v1/auth/login (normal & Master Password)
    │   ├── GuidedCameraScreen.tsx          # Guided multi-angle accident photo capture with sensor checks
    │   ├── ClaimTrackerScreen.tsx          # Real-time claim status, payout & evidence viewer
    │   └── SuperAdminDashboardScreen.tsx   # Mobile telemetry & administrative controls
    └── services/
        ├── mobile-store.tsx                # Shared mobile state & NestJS API synchronization
        ├── offline-queue.ts                # Resilient offline evidence upload queue with retry
        └── sensor-validator.ts             # Accelerometer/gyroscope & GPS stability validation
```

### 2.2 Key Mobile Capabilities
- **Sensor-Validated Guided Capture (`GuidedCameraScreen` + `sensor-validator.ts`)**: Uses `expo-camera`, `expo-location`, and `expo-sensors` to validate device angle, GPS coordinates, and timestamp authenticity at capture time to combat staged/recycled photo fraud.
- **Offline-First Sync (`offline-queue.ts`)**: Queues captured evidence locally when cellular connectivity drops at an accident scene and flushes to NestJS once online.
- **Shared Contracts**: Imports DTOs and enums directly from `@omniclaim/shared-types`.

### 2.3 Running Locally

```bash
pnpm --filter @omniclaim/mobile start      # Expo Dev Server
pnpm --filter @omniclaim/mobile android    # Android emulator/device
pnpm --filter @omniclaim/mobile ios        # iOS simulator
pnpm --filter @omniclaim/mobile web        # Expo Web preview
```
