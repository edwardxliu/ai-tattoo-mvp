# Consistent Tattoo Generation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the tattoo flash and mockup visually consistent, shorten the questionnaire, and add one image-based revision round.

**Architecture:** Keep Vercel frontend plus AWS EC2 FastAPI backend. The backend becomes flash-first: generate the flash, use that flash as the image input for mockup creation, and store a local manifest for revision.

**Tech Stack:** Next.js 16 client component, React 19, plain JavaScript helper module, Node built-in test runner, FastAPI, Python `unittest`, OpenAI Image API.

---

## File Structure

- Create `frontend/app/tattoo-flow.mjs`: question configuration, initial answers, answer list parsing, local summary fallback, request payload builders.
- Create `frontend/app/tattoo-flow.ts`: typed wrapper around the `.mjs` module for the Next.js page.
- Modify `frontend/app/page.tsx`: import the flow module, remove inline question helpers, track `generationId`, `version`, `revisionNote`, and call `/api/revise`.
- Create `frontend/tests/tattoo-flow.test.mjs`: dependency-free tests for questionnaire shape and payload helpers.
- Modify `frontend/package.json`: add `test` script using `node --test`.
- Modify `backend/main.py`: add generation manifests, file-aware image save helpers, Image API edit helpers, `/api/revise`, minimal style defaults, and public URL configuration.
- Create `backend/tests/test_generation_flow.py`: dependency-free `unittest` tests with fake OpenAI image client.

---

### Task 1: Frontend Flow Tests

**Files:**
- Create: `frontend/tests/tattoo-flow.test.mjs`
- Create: `frontend/app/tattoo-flow.mjs`
- Create: `frontend/app/tattoo-flow.ts`
- Modify: `frontend/package.json`

- [ ] **Step 1: Write the failing test**

Create tests that import `frontend/app/tattoo-flow.js` and assert that there are 8 questions, the combined style question defaults toward minimal output, and payload builders produce the API shapes needed by generate and revise.

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd frontend; npm test -- tattoo-flow.test.mjs`

Expected: FAIL because `app/tattoo-flow.mjs` does not exist yet.

- [ ] **Step 3: Write minimal implementation**

Create `tattoo-flow.mjs` with exported `questions`, `initialAnswers`, `splitToList`, `localFallbackSummary`, `localFallbackPrompt`, `buildGeneratePayload`, and `buildRevisePayload`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd frontend; npm test -- tattoo-flow.test.mjs`

Expected: PASS.

### Task 2: Backend Flash-First Generation Tests

**Files:**
- Create: `backend/tests/test_generation_flow.py`
- Modify: `backend/main.py`

- [ ] **Step 1: Write the failing test**

Create a fake OpenAI image client and assert that `generate_tattoo` calls `images.generate` for the flash, then `images.edit` with the generated flash file as input for the mockup. Assert that the response contains `generation_id` and `version: 1`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `python -m unittest discover -s backend/tests`

Expected: FAIL because current backend generates both images independently and does not return a generation manifest id.

- [ ] **Step 3: Write minimal implementation**

Change image generation helpers to return saved file metadata. Add manifest save/load helpers and use `client.images.edit` for the mockup.

- [ ] **Step 4: Run the test to verify it passes**

Run: `python -m unittest discover -s backend/tests`

Expected: PASS.

### Task 3: Backend Revision Tests

**Files:**
- Modify: `backend/tests/test_generation_flow.py`
- Modify: `backend/main.py`

- [ ] **Step 1: Write the failing test**

Assert that `revise_tattoo` loads the manifest, edits the current flash to make a revised flash, edits the revised flash to make a matching mockup, appends version 2, and returns the new URLs.

- [ ] **Step 2: Run the test to verify it fails**

Run: `python -m unittest discover -s backend/tests`

Expected: FAIL because `/api/revise` does not exist yet.

- [ ] **Step 3: Write minimal implementation**

Add `ReviseRequest`, `build_flash_revision_prompt`, `revise_tattoo`, and manifest append behavior.

- [ ] **Step 4: Run the test to verify it passes**

Run: `python -m unittest discover -s backend/tests`

Expected: PASS.

### Task 4: Frontend UI Integration

**Files:**
- Modify: `frontend/app/page.tsx`

- [ ] **Step 1: Update imports and state**

Import the flow helpers, add `generationId`, `version`, `revisionNote`, and `isRevising` state.

- [ ] **Step 2: Wire generation response**

Store `generation_id` and `version` from `/api/generate`.

- [ ] **Step 3: Add revision UI**

Add a textarea and button in the generated result panel. Disable the button when there is no generation id, no revision note, or a request is active.

- [ ] **Step 4: Add revision request**

Call `/api/revise` with `buildRevisePayload(generationId, answers, revisionNote)` and update the displayed version on success.

### Task 5: Verification

**Files:**
- No new files.

- [ ] **Step 1: Run frontend tests**

Run: `cd frontend; npm test`

Expected: PASS.

- [ ] **Step 2: Run frontend lint**

Run: `cd frontend; npm run lint`

Expected: PASS.

- [ ] **Step 3: Run frontend build**

Run: `cd frontend; npm run build`

Expected: PASS.

- [ ] **Step 4: Run backend tests**

Run: `python -m unittest discover -s backend/tests`

Expected: PASS.

- [ ] **Step 5: Browser smoke test**

Start local frontend and backend if API credentials are available, open `http://localhost:3000`, verify the interface shows 8 questions, and verify the result panel exposes a revision field after generation.
