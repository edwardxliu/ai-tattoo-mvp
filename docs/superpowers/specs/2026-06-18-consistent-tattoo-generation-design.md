# Consistent Tattoo Generation Design

## Goal

Keep the current deployment shape: a Vercel-hosted Next.js frontend talks to the FastAPI backend running on AWS EC2. Improve the MVP by making tattoo flash and body placement mockup visually consistent, shortening the questionnaire, adding one post-generation revision round, and making minimal symbolic tattoo output the default.

## Scope

In scope:
- Reduce the fixed questionnaire to 8 main questions.
- Limit follow-up behavior so the full flow does not drift back toward 12 questions.
- Generate the tattoo flash first, then use that flash image as the reference input for the body mockup.
- Add a revision endpoint that uses the current flash as the reference, creates a revised flash, then creates a matching revised mockup.
- Persist lightweight generation manifests in `backend/outputs` so revision requests can find the current image files.
- Prefer minimal, fine-line, restrained, symbolic prompt language by default.

Out of scope:
- Moving the backend into Vercel functions.
- Adding S3, a database, payment, accounts, or authentication.
- Implementing unlimited revision history.

## Product Flow

The frontend asks 8 main questions:
1. Personal story, moment, memory, or feeling.
2. Symbol, object, or scene.
3. Emotional tone, up to 3 choices.
4. Combined energy and visual style.
5. Body placement.
6. Include or avoid.
7. Mantra or inner sentence.
8. Final personal note.

After the review stage, `POST /api/generate` returns one generation version:
- `generation_id`
- `version`
- `image_size`
- `design_summary`
- `flash_prompt`
- `mockup_prompt`
- `flash_image_url`
- `mockup_image_url`

The result area includes a revision note field. Submitting it calls `POST /api/revise` with the `generation_id`, the current answers, and the revision note. The backend creates version 2 by editing the current flash first, then using the revised flash as reference for the revised mockup.

## Backend Design

`backend/main.py` keeps FastAPI and local file storage. Generation uses:
- `client.images.generate(...)` for the initial flash.
- `client.images.edit(image=[open(flash_path, "rb")], ...)` for the initial mockup.
- `client.images.edit(image=[open(current_flash_path, "rb")], ...)` for revised flash.
- `client.images.edit(image=[open(revised_flash_path, "rb")], ...)` for revised mockup.

The backend writes a manifest JSON file per generation:

```json
{
  "generation_id": "uuid",
  "image_size": "1024x1536",
  "versions": [
    {
      "version": 1,
      "flash_filename": "flash_uuid.png",
      "mockup_filename": "mockup_uuid.png",
      "flash_prompt": "...",
      "mockup_prompt": "...",
      "revision_note": ""
    }
  ]
}
```

Image URLs are built from `API_PUBLIC_BASE_URL`, defaulting to `http://localhost:8000` for local development.

## Frontend Design

Extract questionnaire and pure helpers to `frontend/app/tattoo-flow.mjs`, with a typed `frontend/app/tattoo-flow.ts` wrapper for the Next.js page. The client page imports the typed wrapper and focuses on UI state. Node's built-in test runner imports the `.mjs` module directly, so the questionnaire can be verified without adding dependencies.

The result panel keeps current image URLs plus `generationId` and `version`. After a successful first generation, it shows a revision textarea and button. A successful revision replaces the current displayed flash/mockup with the new version and updates the version label.

## Error Handling

- If `/api/revise` receives an unknown `generation_id`, return 404.
- If a manifest points to a missing image file, return 500 with a clear backend error.
- If OpenAI image generation fails, return 500 and keep the frontend on the current version.
- If revision note is empty, the frontend disables the revision button.

## Testing

Backend tests use Python `unittest` and a fake OpenAI image client:
- Initial generation calls `images.generate` for flash and `images.edit` for mockup.
- `/api/revise` uses the previous flash as input and returns version 2.
- Prompt builders include minimal/fine-line default direction.

Frontend tests use Node's built-in `node --test`:
- The question list has exactly 8 items.
- Combined energy/style question includes minimal language.
- Generate/revise payload helpers preserve `answers`, `generation_id`, and notes.
