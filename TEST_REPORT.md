# وِصَال | WESAL — Consolidated Test & Build Verification Report

- **Project**: وِصَال | WESAL Enterprise Delivery & Commerce Ecosystem
- **Execution Environment**: Linux Container (`Node.js` + Vite + Express + Drizzle ORM)
- **Production API URL Preserved**: `https://mawasil-ultimate-enterprise-ecosystem.ai.studio`

## 1. Automated Unit & End-to-End Integration Tests
Command: `npx tsx --test src/core/*.test.ts src/server/*.test.ts tests/e2e_ecosystem.test.ts`

- **Core & Server Unit Tests (`src/core/*.test.ts`, `src/server/*.test.ts`)**: **24 / 24 PASSED**
  - `discountEngine.test.ts`: 3 / 3 passed (single-approval lock, duplicate approval block, bounded redemption)
  - `dispatchEngine.test.ts`: 3 / 3 passed (zone & GPS candidate ranking, exclusion list)
  - `geo.test.ts`: 4 / 4 passed (Haversine distance, radius check, ETA, route interpolation)
  - `offlineQueue.test.ts`: 2 / 2 passed (idempotency deduplication, bounded exponential backoff)
  - `orderEngine.test.ts`: 3 / 3 passed (state transitions, invalid transition rejection, role permissions)
  - `pricingEngine.test.ts`: 4 / 4 passed (YER distance fees, percentage coupons, refund bounds)
  - `reorderEngine.test.ts`: 2 / 2 passed (price diff & unavailable items detection)
  - `githubReleases.test.ts`: 3 / 3 passed (Customer/Driver/Desktop GitHub asset matching & URL safety)
- **Full Ecosystem Integration Suite (`tests/e2e_ecosystem.test.ts`)**: **1 / 1 PASSED**
  - Verified `/api/health`, `/api/public/site-config`, `/api/public/stores`, `/api/public/offers` (`WESAL15`, `MAWASIL15`, `YEMEN500`), WebSocket unauthenticated rejection (`4001`), role portal isolation (`CUSTOMER_APP`, `DRIVER_APP`, `DESKTOP`, `WEB`), biometric registration/login/reset/disable, file magic-byte upload guard (`415`), Merchant KDS, Driver onboarding & GPS batch sync, idempotent WALLET checkout, pickup proof capture (`pickupProofUrl`), OTP handover, wallet refunds on cancel/reject, session revocation (`401`), Store `VERY_BUSY` load status, One-Time Discount single-approval lock (`409` duplicate block & `409` double-redeem block), KYC `NEEDS_RESIGN` driver re-signing, Reorder Price Diff (`oldUnitPrice` / `newUnitPrice`), and Biometric/Password Step-Up Verification (`403` without `actionProof`, `200` after `/api/auth/verify-action`).
- **Total Automated Result**: **25 / 25 PASSED, 0 FAILED**

## 2. TypeScript & Build Verification Across All Workspaces
| Component | Verification Command | Result | Output / Measured Size |
| --- | --- | --- | --- |
| Central Backend & Web Storefront (`src/`, `server.ts`) | `compile_applet` (`vite build`), `lint_applet` (`tsc --noEmit`) | **PASSED** | `dist/` = **3.4 MB** (`0` TS/Vite errors) |
| Customer Mobile (`apps/mawasil-customer`) | `npm --prefix apps/mawasil-customer run typecheck` | **PASSED** | `tsc --noEmit` exited 0 |
| Driver Mobile (`apps/mawasil-driver`) | `npm --prefix apps/mawasil-driver run typecheck` | **PASSED** | `tsc --noEmit` exited 0 |
| Desktop Console (`apps/mawasil-desktop`) | `npx tsc -p tsconfig.json --noEmit`, `npx tsc -p tsconfig.electron.json --noEmit`, `npm --prefix apps/mawasil-desktop run build` | **PASSED** | `dist-renderer` = **601.43 KB**, `dist-electron` = **5.0 KB** |
| Source Codebase Size (excl. `node_modules`/`.git`/builds) | `du -sh --exclude=... .` | **PASSED** | **7.2 MB** (strictly under **250 MB** limit) |

> Native release binaries (`MAWASIL-Customer.apk`, `MAWASIL-Customer-iOS.ipa`, `MAWASIL-Driver.apk`, `MAWASIL-Driver-iOS.ipa`, `MAWASIL-Desktop-Setup.exe`) are compiled and signed on GitHub Actions runners via `.github/workflows/mawasil-release.yml` with Node.js 24, Gradle HTTP 429 retry + cache, Android R8/ProGuard shrinking, and automated `< 250 MB` artifact assertions.

## 3. Live Headless Chromium Inspection (`playwright-cli`)
- **Desktop `1440x900`**: Inspected `/` (Arabic RTL Light Mode, Soft Slate Dark Mode `#12151C` / `#1A1E28` / `#232836`, and English LTR mode), `/restaurants`, `/store/qasr-saba-royal-kitchen`, `/faq`, `/company`, and `/downloads` (`v2.4.0-13` live GitHub release tags). Confirmed zero console errors, zero horizontal overflow (`scrollWidth: 1440`), instant SWR cache startup hydration with no blocking connection spinners, Light/Dark toggle, and Maamari Tech Technical Support attribution (`+967 771 540 727`).
- **Mobile `390x844`**: Confirmed zero horizontal overflow across `/` and `/faq` (`scrollWidth: 390`, `mobileOverflow: false`), responsive bottom navigation bar, backdrop drawer dismissal, and `0` console errors.
