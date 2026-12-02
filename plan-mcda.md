# MCDA Alignment Plan — Complete Aggregation Only

**Project:** `C:\dev\logistic`
**Source method document:** `m_thodes_d_analyse_multicrit_res.md`
**Status:** Implemented and verified — see `docs/checklist.md`

---

## 1. Goal

Make the project use the **complete aggregation** methods from the TD correctly, for **all four ranking flows**, not only drivers.

Complete aggregation means every candidate receives one final score built from all criteria. That is what the API needs in order to rank candidates and return the top-K.

---

## 2. Scope

### In scope

- Complete aggregation methods: **WSM**, **WPM**, **TOPSIS**, **HYBRID** (current WSM + TOPSIS blend).
- Real **AHP** weight calculation from a pairwise comparison matrix.
- Consistency ratio check (CR < 0.10).
- Custom criteria weights.
- All four ranking flows:
  - `rank-bids`
  - `rank-drivers`
  - `rank-orders`
  - `mobilize-surge`
- Stateless MCDA calculator endpoints: `/v1/mcda/ahp`, `/v1/mcda/wsm`, `/v1/mcda/wpm`.
- Tests based on the TD examples.
- Short French LaTeX report.
- Docker setup for backend + database (files only, not built or started).
- **One frontend control only:** a method selector (dropdown) in the request form so the user can choose `HYBRID`, `WSM`, `WPM`, or `TOPSIS`. No other frontend redesign.

### Out of scope

- **Partial aggregation:** ELECTRE I, ELECTRE II/III/IV, PROMETHEE, MELCHIOR.
- **Local aggregation:** goal programming, STEM, improvement cones.
- Any frontend change other than the method selector and confirming scores are shown out of 100.
- Database schema changes.
- Building or pulling Docker images.

---

## 3. Ranking flows and attributes

| Flow | What is ranked | Attributes (in order) |
|---|---|---|
| `rank-bids` | Bids attached to one order | `price`, `proximity`, `reputation`, `equipment`, `eta` |
| `rank-drivers` | Drivers for a shipment | `price`, `proximity`, `reputation`, `equipment`, `eta` |
| `rank-orders` | Open orders for one driver | `price`, `backhaul`, `waiting`, `proximity`, `reputation` |
| `mobilize-surge` | Drivers for a 7-day roster | `price`, `proximity`, `reputation`, `equipment`, `eta` |

`mobilize-surge` ranks drivers with the same five attributes as `rank-drivers`, then allocates the best drivers to ACTIVE and STANDBY slots.

`surge-replacement` and `feedback` are not ranking flows and are not changed.

---

## 4. Aggregation methods

### 4.1 WSM — Weighted Sum Method

```
score = Σ (w_k × s_k)
```

Where `s_k` is the normalized score of criterion `k` in `[0, 1]` and `w_k` is its weight.

Output is scaled to `0–100`.

### 4.2 WPM — Weighted Product Method

```
score = Π (s_k ^ w_k)
```

Scores are clipped to a small positive value to avoid a zero collapsing the whole product.

Output is scaled to `0–100`.

### 4.3 TOPSIS

Current implementation is kept:

```
D+ = sqrt(Σ (s_k - 1)²)
D- = sqrt(Σ (s_k - 0)²)
C  = D- / (D+ + D-)
```

Fixed ideal and anti-ideal points are kept, so adding an inferior candidate does not reorder the top-K.

### 4.4 HYBRID — current default

```
composite = 100 × (α × WSM + (1 - α) × TOPSIS) - rest_penalty
```

`α = 0.5` by default.

**The default remains HYBRID**, so existing requests produce the same results as today.

---

## 5. Weights and AHP

### 5.1 Weight sources

Each ranking request can use:

1. The current preset weights (default).
2. Custom weights (`criteria_weights`).
3. An AHP pairwise matrix (`pairwise_matrix`).

### 5.2 AHP

AHP will be implemented properly:

1. Validate the matrix: square, positive, reciprocal, diagonal equal to 1.
2. Normalize each column by its sum.
3. Average each row to obtain the weights.
4. Compute `λmax`, consistency index `CI`, and consistency ratio `CR`.
5. Reject the request when `CR ≥ 0.10`.

This replaces the current preset consistency check, which is computed from the weights themselves and therefore always reports a ratio of almost zero.

### 5.3 Matrix order

- `rank-bids`, `rank-drivers`, `mobilize-surge`:
  `price, proximity, reputation, equipment, eta`
- `rank-orders`:
  `price, backhaul, waiting, proximity, reputation`

The order is also returned in the API response so callers know how to read the weights.

### 5.4 Preset weights

The current preset values are kept so the frontend and existing rankings stay stable.

| Preset | Price | Proximity | Reputation | Equipment | ETA |
|---|---:|---:|---:|---:|---:|
| `BALANCED` | 0.30 | 0.25 | 0.20 | 0.15 | 0.10 |
| `COST_OPTIMIZER` | 0.50 | 0.15 | 0.15 | 0.10 | 0.10 |
| `EXPRESS_URGENT` | 0.10 | 0.35 | 0.20 | 0.10 | 0.25 |
| `HAZMAT_SECURITY` | 0.10 | 0.15 | 0.40 | 0.25 | 0.10 |

Driver-side `rank-orders` weights:

| Price / net revenue | Backhaul | Waiting | Proximity | Shipper payment |
|---:|---:|---:|---:|---:|
| 0.40 | 0.25 | 0.15 | 0.10 | 0.10 |

---

## 6. API changes

### 6.1 Ranking requests

Add the same optional fields to all four ranking request types:

| Field | Type | Default | Purpose |
|---|---|---|---|
| `aggregation` | `HYBRID`, `WSM`, `WPM`, `TOPSIS` | `HYBRID` | Select the complete aggregation method |
| `criteria_weights` | object | `null` | Custom weights |
| `pairwise_matrix` | 5×5 array | `null` | AHP input |

Rules:

- `criteria_weights` and `pairwise_matrix` are mutually exclusive.
- Custom weights must contain exactly the five attributes of that flow.
- Weights must be non-negative and sum to 1.
- AHP must satisfy `CR < 0.10`.
- If neither is supplied, the preset weights are used.
- If `aggregation` is omitted, behaviour is unchanged.

### 6.2 New stateless endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/v1/mcda/ahp` | POST | Pairwise matrix → weights, λmax, CI, CR, consistency |
| `/v1/mcda/wsm` | POST | Performance matrix + weights → scores + ranking |
| `/v1/mcda/wpm` | POST | Performance matrix + weights → scores + ranking |

These endpoints:

- accept any criteria list,
- do not read or write the database,
- use the same `X-API-Key` authentication,
- are useful for demonstrating the TD examples through `/docs`.

No ELECTRE or goal-programming endpoint.

### 6.3 Response metadata

All four ranking responses gain:

- `aggregation` — method used,
- `weights` — weights used,
- `ahp_consistency_ratio` — only when AHP was used.

These are additive fields and do not break existing clients.

### 6.4 Frontend method selector (only frontend change)

Add one control to the request form in `frontend/src/features/control/RequestDock.tsx`:

- a dropdown labelled **Aggregation method**,
- options: `HYBRID` (default), `WSM`, `WPM`, `TOPSIS`,
- the selected value is sent as `aggregation` in the request body.

Supporting type change:

- add `AggregationMethod` to `frontend/src/api/types.ts`,
- allow `aggregation?: AggregationMethod` on the three ranking request types.

No other frontend behaviour is changed.

The composite score is already computed on a `0–100` scale by the backend and the results list already renders `/ 100`. Verify that the score shown in the results and inspector remains out of 100; add a small `/100` label to the gauge only if it is missing.

---

## 7. Code changes by file

### New files

| File | Purpose |
|---|---|
| `backend/decisions/engine/mcda.py` | AHP, WSM, WPM, shared dispatch |
| `backend/decisions/mcda_schemas.py` | Request/response schemas for `/v1/mcda` |
| `backend/decisions/mcda_api.py` | Stateless MCDA router |
| `backend/decisions/tests/test_mcda.py` | Pure method tests |
| `backend/decisions/tests/test_mcda_api.py` | Endpoint tests |
| `docs/rapport_projet.tex` | French LaTeX report |
| `docs/checklist.md` | Done/progress checklist for hand-off |
| `backend/Dockerfile` | Backend image |
| `docker-compose.yml` | Backend + PostgreSQL |
| `backend/.dockerignore` | Docker build exclusions |

### Modified files

| File | Change |
|---|---|
| `backend/decisions/engine/presets.py` | Real AHP matrix support; resolve preset/custom/AHP weights |
| `backend/decisions/engine/scoring.py` | Dispatch WSM / WPM / TOPSIS / HYBRID |
| `backend/decisions/engine/__init__.py` | Export new functions |
| `backend/decisions/schemas.py` | Add aggregation and weight fields to ranking requests/responses |
| `backend/decisions/services.py` | Use selected method and weights in all four flows; persist metadata |
| `backend/config/api.py` | Mount `/v1/mcda` router |
| `backend/requirements.txt` | Add Gunicorn |
| `backend/decisions/tests/test_presets.py` | Update AHP consistency tests |
| `backend/decisions/tests/test_scoring.py` | Add method dispatch tests |
| `backend/decisions/tests/test_services.py` | Cover all four ranking flows |
| `backend/README.md` | Document methods and endpoints |
| `backend/IMPLEMENTATION.md` | Correct the AHP description and record the new methods |
| `frontend/src/features/control/RequestDock.tsx` | Add the aggregation method dropdown |
| `frontend/src/api/types.ts` | Add `AggregationMethod` and allow `aggregation` on ranking requests |

### No migration

The chosen method and weights are stored in the existing `ShipmentRequest.applied_weights` JSONB field. No new table or column is required.

---

## 8. Tests

### Pure method tests

- AHP on the TD matrix:
  `RAM / ROM / BATTERIE / PROCESSEUR` → approximately `19.5 / 64.5 / 7.8 / 7.8 %`.
- AHP CR below `0.10`.
- Inconsistent matrix rejected.
- WPM on the TD example:
  Action 1 = `0.0204`, Action 2 = `0.0276`.
- WSM calculation against hand-computed values.
- TOPSIS bounds and determinism.

### Ranking-flow tests

For each of `rank-bids`, `rank-drivers`, `rank-orders`, `mobilize-surge`:

- default request behaves as before,
- `WSM` request uses the weighted sum,
- `WPM` request uses the weighted product,
- `TOPSIS` request uses TOPSIS only,
- `HYBRID` request uses the current blend,
- custom weights are applied,
- AHP matrix weights are applied,
- `rank-orders` uses its own five attributes,
- `mobilize-surge` uses the selected method before ACTIVE / STANDBY allocation.

### Regression

- Existing tests pass.
- Existing request payloads produce the same ranking as before.
- Tenant scoping and persistence are unchanged.

---

## 9. LaTeX report

**File:** `docs/rapport_projet.tex`
**Language:** French
**Length:** approximately 4–6 pages

Content:

1. The complete-aggregation method used.
2. The attributes and their weights.
3. Step-by-step calculation of one recommendation:
   - normalization,
   - WSM,
   - TOPSIS,
   - hybrid composite and rest penalty,
   - ranking and tie-breaking.
4. How AHP derives weights from a pairwise matrix and checks consistency.
5. A table of the four ranking flows and their attributes.
6. Focus on theoretical methods and chosen parameters (no web app technical details).

No ELECTRE and no goal-programming section.

---

## 10. Docker

### `backend/Dockerfile`

- Base image: `python:3.15-slim`.
- Install `requirements.txt`.
- Run migrations.
- Serve with Gunicorn on port `8000`.

### `docker-compose.yml`

Services:

- `db`:
  - image `postgres:18-alpine`,
  - named volume,
  - `pg_isready` healthcheck,
  - host port `5433` mapped to container `5432`.
- `backend`:
  - build context `./backend`,
  - `POSTGRES_HOST=db`,
  - port `8000:8000`,
  - waits for the database healthcheck,
  - healthcheck against `/v1/health`.

No image is pulled or built as part of this task.

---

## 11. Acceptance criteria

- Only complete aggregation is implemented.
- All four ranking flows accept `aggregation`, `criteria_weights`, and `pairwise_matrix`.
- Default behaviour is unchanged.
- AHP produces real weights and rejects inconsistent matrices.
- WSM and WPM produce correct rankings.
- Existing and new tests pass.
- The frontend has exactly one new control: an aggregation method dropdown.
- Scores shown in the UI remain out of 100.
- The LaTeX report explains the method, weights, and calculation.
- Docker files are present and syntactically valid, but no container is started.
