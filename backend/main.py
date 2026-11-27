import base64
import inspect
import json
import os
import re
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from openai import OpenAI
from pydantic import BaseModel


load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
TEXT_MODEL = os.getenv("TEXT_MODEL", "gpt-5.4-mini")
IMAGE_MODEL = os.getenv("IMAGE_MODEL", "gpt-image-2")
IMAGE_QUALITY = os.getenv("IMAGE_QUALITY", "low")


def normalize_api_public_base_url(value: Optional[str]) -> str:
    raw = (value or "http://localhost:8000").strip().strip("\"'").rstrip("/")
    if raw.startswith("os.getenv("):
        raise RuntimeError("API_PUBLIC_BASE_URL must be a URL, not Python code.")

    parsed = urlparse(raw)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise RuntimeError("API_PUBLIC_BASE_URL must be an absolute http(s) URL.")

    return raw


API_PUBLIC_BASE_URL = normalize_api_public_base_url(os.getenv("API_PUBLIC_BASE_URL"))

if not OPENAI_API_KEY:
    raise RuntimeError("Missing OPENAI_API_KEY. Please set it in backend/.env.")

client = OpenAI(api_key=OPENAI_API_KEY)

BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "outputs"
OUTPUT_DIR.mkdir(exist_ok=True)

app = FastAPI(title="AI Tattoo MVP API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://ai-tattoo-mvp.vercel.app/",
        "https://ai-tattoo-1sadbcget-edward-lius-projects.vercel.app",
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/outputs", StaticFiles(directory=str(OUTPUT_DIR)), name="outputs")


class NextQuestionRequest(BaseModel):
    question_id: str
    question: str
    answer: str
    answers: Dict[str, str]


class GenerateRequest(BaseModel):
    answers: Dict[str, str]
    refinement_note: Optional[str] = ""
    include_mockup: bool = True


class ReviseRequest(BaseModel):
    generation_id: str
    answers: Dict[str, str]
    revision_note: str


DEFAULT_MINIMAL_STYLE = """
Default visual direction:
- Minimal, fine-line, restrained, symbolic tattoo design.
- Clean readable silhouette with enough negative space to be tattooable.
- Prefer subtle poetic symbolism over literal illustration.
- Avoid heavy shading, dense realism, busy detail, thick ornamental decoration, and poster-like composition unless the user explicitly asks for them.
""".strip()


def safe_json_loads(text: str) -> Dict[str, Any]:
    try:
        return json.loads(text)
    except Exception:
        start = text.find("{")
        end = text.rfind("}")
        if start >= 0 and end > start:
            return json.loads(text[start : end + 1])
        raise


def chat_json(system_prompt: str, user_prompt: str) -> Dict[str, Any]:
    """
    闁?Chat Completions 闁稿淇烘禍銈夋煂?JSON 閺夊牊鎸搁崵顓㈠Υ?
    濠碘€冲€归悘澶嬫媴閻樺弶鍊甸梻鍫涘灩閸?Responses API闁挎稑濂旂弧鍐矗椤栨瑤绨伴柟璺猴龚缁绘牗绋夐鍕瘣闁轰焦婢樺畷鐔兼偑椤掍焦绂岄柟骞垮灪鐢偓闁?
    """
    resp = client.chat.completions.create(
        model=TEXT_MODEL,
        temperature=0.2,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    )
    content = resp.choices[0].message.content or "{}"
    return safe_json_loads(content)


def choose_image_size(placement: Optional[str]) -> str:
    p = (placement or "").lower()

    portrait_keywords = [
        "forearm",
        "arm",
        "spine",
        "ribs",
        "rib",
        "ankle",
        "calf",
        "leg",
        "thigh",
        "shin",
    ]

    landscape_keywords = [
        "shoulder",
        "upper back",
        "back",
        "collarbone",
        "chest",
        "sternum",
    ]

    square_keywords = [
        "wrist",
        "behind ear",
        "ear",
        "hand",
        "neck",
    ]

    if any(k in p for k in portrait_keywords):
        return "1024x1536"

    if any(k in p for k in landscape_keywords):
        return "1536x1024"

    if any(k in p for k in square_keywords):
        return "1024x1024"

    return "1024x1024"


def fallback_follow_up(question_id: str, answer: str) -> Dict[str, Any]:
    """
    闂傚啫寮堕娑㈠棘閸ャ劍鎷辨俊顖椻偓宕団偓閿嬪緞鏉堫偉袝闁哄啯婀归懙鎴﹀棘椤撶喓銈︾紒瀣儍閳?
    闁告瑯浜滈顕€寮界粙璺ㄥ闂傚偆鍣ｉ。浠嬪磻濮樿埖濮滈悽顖涚摃娴溿倝鏌岃箛鏇熺暠闁哄牜鍓欏﹢鎾触椤栨艾绲虹€殿喖绻楅幏鐑芥⒒椤旇　鍋?
    """
    short = len(answer.strip()) < 12

    if question_id == "narrative" and short:
        return {
            "should_follow_up": True,
            "follow_up_question": "What part of that memory or feeling still stays with you?",
            "follow_up_reason": "The core narrative is very brief.",
        }

    if question_id == "symbol" and short:
        return {
            "should_follow_up": True,
            "follow_up_question": "Should this symbol feel gentle, powerful, fragile, mysterious, or protective?",
            "follow_up_reason": "The symbol needs emotional direction.",
        }

    if question_id == "emotions" and short:
        return {
            "should_follow_up": True,
            "follow_up_question": "Which one emotion matters most, and should it feel soft or intense?",
            "follow_up_reason": "The emotional tone is too broad.",
        }

    if question_id == "mantra" and short:
        return {
            "should_follow_up": True,
            "follow_up_question": "What do you want this sentence to remind you of when life gets difficult?",
            "follow_up_reason": "The mantra needs more personal grounding.",
        }

    return {
        "should_follow_up": False,
        "follow_up_question": "",
        "follow_up_reason": "",
    }


@app.get("/api/health")
def health():
    return {"status": "ok"}


def output_url(filename: str) -> str:
    return f"{API_PUBLIC_BASE_URL}/outputs/{filename}"


def manifest_path(generation_id: str) -> Path:
    return OUTPUT_DIR / f"{generation_id}.json"


def save_manifest(manifest: Dict[str, Any]) -> None:
    path = manifest_path(manifest["generation_id"])
    path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")


def load_manifest(generation_id: str) -> Dict[str, Any]:
    path = manifest_path(generation_id)
    if not path.exists():
        raise HTTPException(status_code=404, detail="Generation not found.")

    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Generation manifest is unreadable: {exc}")


def latest_manifest_version(manifest: Dict[str, Any]) -> Dict[str, Any]:
    versions = manifest.get("versions") or []
    if not versions:
        raise HTTPException(status_code=500, detail="Generation manifest has no versions.")
    return versions[-1]


@app.post("/api/next-question")
def next_question(req: NextQuestionRequest):
    if req.question_id not in ["narrative", "symbol", "emotions", "mantra"]:
        return {
            "should_follow_up": False,
            "follow_up_question": "",
            "follow_up_reason": "",
        }

    system_prompt = """
You are a warm tattoo discovery guide.

Your job is to decide whether one gentle follow-up question would help create a more personal symbolic tattoo concept.

Only ask a follow-up if the user's answer is:
- too vague,
- emotionally thin,
- missing symbolic direction,
- or likely to produce a generic tattoo image.

Do not ask a follow-up just to collect more data.
Do not ask more than one follow-up.
Avoid technical wording.

Return strict JSON only:
{
  "should_follow_up": true or false,
  "follow_up_question": "one short warm follow-up question, or empty string",
  "follow_up_reason": "brief internal reason"
}
""".strip()

    user_prompt = f"""
Question id: {req.question_id}
Question: {req.question}
User answer: {req.answer}

Existing answers:
{json.dumps(req.answers, ensure_ascii=False, indent=2)}
""".strip()

    try:
        data = chat_json(system_prompt, user_prompt)

        return {
            "should_follow_up": bool(data.get("should_follow_up", False)),
            "follow_up_question": data.get("follow_up_question", "") or "",
            "follow_up_reason": data.get("follow_up_reason", "") or "",
        }

    except Exception:
        return fallback_follow_up(req.question_id, req.answer)


def create_design_brief(answers: Dict[str, str], image_size: str, refinement_note: str = "") -> Dict[str, Any]:
    system_prompt = """
You are a symbolic tattoo art director.

Transform the user's answers into a concise tattoo design interpretation.

The brand experience is emotional and symbolic, not technical.
Avoid wording like "specifications" or "parameters".
Do not invent traumatic details.
Do not overcomplicate the tattoo.
Do not recommend cultural or religious symbols unless the user explicitly asked for them.
If the user did not ask for a heavier style, interpret the direction as minimal, fine-line, restrained, and symbolic.
The user's "energy" answer may also contain visual style preferences.

Return strict JSON only:
{
  "story": "one sentence interpretation of the personal narrative",
  "symbols": ["symbol 1", "symbol 2"],
  "emotionalTone": ["tone 1", "tone 2"],
  "energy": ["energy 1", "energy 2"],
  "styleDirection": ["style 1", "style 2"],
  "placement": "placement if provided",
  "mantra": "the user's sentence or a cleaned version",
  "compositionAdvice": "short advice about body flow and composition"
}
""".strip()

    user_prompt = f"""
User answers:
{json.dumps(answers, ensure_ascii=False, indent=2)}

Chosen image size:
{image_size}

User's final refinement before generation:
{refinement_note or "none"}
""".strip()

    data = chat_json(system_prompt, user_prompt)

    return {
        "story": data.get("story", ""),
        "symbols": data.get("symbols", []),
        "emotionalTone": data.get("emotionalTone", []),
        "energy": data.get("energy", []),
        "styleDirection": data.get("styleDirection", []),
        "placement": data.get("placement", answers.get("placement", "")),
        "mantra": data.get("mantra", answers.get("mantra", "")),
        "compositionAdvice": data.get("compositionAdvice", ""),
    }

def build_flash_prompt(answers: Dict[str, str], summary: Dict[str, Any], image_size: str, refinement_note: str = "") -> str:
    symbols = ", ".join(summary.get("symbols") or [])
    emotional_tone = ", ".join(summary.get("emotionalTone") or [])
    energy = ", ".join(summary.get("energy") or [])
    style_direction = ", ".join(summary.get("styleDirection") or [])

    include_avoid = answers.get("includeAvoid", "").strip() or "none"
    extra = answers.get("extra", "").strip() or "none"

    return f"""
Create one original symbolic tattoo flash design on a clean plain white background.

Narrative layer:
{summary.get("story", "")}

Symbolic layer:
Use these symbols or symbolic directions: {symbols or answers.get("symbol", "not specified")}.

Emotional tone layer:
The tattoo should carry: {emotional_tone or answers.get("emotions", "not specified")}.

Energy layer:
The design should feel: {energy or answers.get("energy", "not specified")}.

Visual style layer:
Use this visual direction: {style_direction or answers.get("styles") or answers.get("energy") or "minimal fine-line, symbolic, restrained"}.

{DEFAULT_MINIMAL_STYLE}

Placement / body flow layer:
Placement: {summary.get("placement") or answers.get("placement") or "not specified"}.
Composition advice: {summary.get("compositionAdvice") or "Make the composition balanced, tattooable, and readable."}
Canvas size: {image_size}.

Inner sentence:
{summary.get("mantra") or answers.get("mantra") or "not specified"}.
Do not include the sentence as visible text unless the user explicitly requested text.

Final refinement:
{refinement_note or "none"}

Include / avoid:
{include_avoid}

Extra personal context:
{extra}

Output rules:
- Create a tattoo flash / stencil reference.
- Plain white background.
- No skin, no body, no person, no watermark, no UI.
- Clear linework, tattooable composition.
- Minimal fine-line direction by default.
- Prefer symbolic elegance over literal illustration.
""".strip()

def build_mockup_prompt(answers: Dict[str, str], summary: Dict[str, Any], image_size: str, refinement_note: str = "") -> str:
    placement = summary.get("placement") or answers.get("placement") or "forearm"

    symbols = ", ".join(summary.get("symbols") or [])
    emotional_tone = ", ".join(summary.get("emotionalTone") or [])
    energy = ", ".join(summary.get("energy") or [])
    style_direction = ", ".join(summary.get("styleDirection") or [])

    return f"""
Create a realistic but tasteful body placement mockup of a tattoo.

Tattoo concept:
- Story: {summary.get("story", "")}
- Symbols: {symbols or answers.get("symbol", "not specified")}
- Emotional tone: {emotional_tone or answers.get("emotions", "not specified")}
- Energy: {energy or answers.get("energy", "not specified")}
- Style: {style_direction or answers.get("styles") or answers.get("energy") or "minimal fine-line, symbolic, restrained"}
- Placement: {placement}
- Refinement: {refinement_note or "none"}

Mockup requirements:
- Use the provided tattoo flash reference image as the exact tattoo design source.
- Preserve the same core symbols, linework, silhouette, and minimal fine-line style from the reference flash.
- Show the tattoo placed naturally on the specified body area.
- Use a clean, neutral, tasteful body crop.
- Focus on the relevant area only; do not show a full person if unnecessary.
- Keep the tattoo scale realistic.
- The tattoo must look like the same design from the reference image, not a new interpretation of the same concept.
- No watermark, no UI, no text overlays.
- Keep the overall aesthetic refined and premium.
""".strip()


def build_flash_revision_prompt(
    answers: Dict[str, str],
    summary: Dict[str, Any],
    previous_flash_prompt: str,
    revision_note: str,
) -> str:
    return f"""
Revise the provided tattoo flash reference image.

Keep:
- The same overall symbolic concept.
- The same minimal, fine-line, restrained tattoo language.
- The design tattooable, readable, and suitable as a flash / stencil reference.
- A clean plain white background.

Apply this user revision:
{revision_note}

Original design direction:
- Story: {summary.get("story") or answers.get("narrative", "")}
- Symbols: {", ".join(summary.get("symbols") or []) or answers.get("symbol", "not specified")}
- Emotional tone: {", ".join(summary.get("emotionalTone") or []) or answers.get("emotions", "not specified")}
- Placement: {summary.get("placement") or answers.get("placement") or "not specified"}
- Mantra: {summary.get("mantra") or answers.get("mantra") or "not specified"}

Previous flash prompt:
{previous_flash_prompt}

Output rules:
- Return one revised tattoo flash design.
- Preserve identity from the reference image while applying the requested change.
- No skin, no body, no person, no watermark, no UI, no extra captions.
- Do not add visible words unless the user explicitly asks for text.
""".strip()

# def build_image_prompt(answers: Dict[str, str], summary: Dict[str, Any], image_size: str) -> str:
#     symbols = ", ".join(summary.get("symbols") or [])
#     emotional_tone = ", ".join(summary.get("emotionalTone") or [])
#     energy = ", ".join(summary.get("energy") or [])
#     style_direction = ", ".join(summary.get("styleDirection") or [])

#     include_avoid = answers.get("includeAvoid", "").strip() or "none"
#     extra = answers.get("extra", "").strip() or "none"

#     return f"""
# Create one original symbolic tattoo flash design on a clean plain white background.

# Narrative layer:
# {summary.get("story", "")}

# Symbolic layer:
# Use these symbols or symbolic directions: {symbols or answers.get("symbol", "not specified")}.

# Emotional tone layer:
# The tattoo should carry: {emotional_tone or answers.get("emotions", "not specified")}.

# Energy layer:
# The design should feel: {energy or answers.get("energy", "not specified")}.

# Visual style layer:
# Use this visual direction: {style_direction or answers.get("styles", "fine line, symbolic, minimal")}.

# Placement / body flow layer:
# Placement: {summary.get("placement") or answers.get("placement") or "not specified"}.
# Composition advice: {summary.get("compositionAdvice") or "Make the composition balanced, tattooable, and readable."}
# Image canvas: {image_size}.

# Inner sentence:
# {summary.get("mantra") or answers.get("mantra") or "not specified"}.
# Do not include the sentence as visible text unless the user explicitly requested words in the tattoo.

# Include / avoid:
# {include_avoid}

# Extra personal context:
# {extra}

# Output rules:
# - Create a tattoo flash / stencil reference, not a body mockup.
# - No human skin, no hands, no arms, no person wearing the tattoo.
# - No watermark, no logo, no UI, no frame, no extra captions.
# - Keep linework clear and tattooable.
# - Prefer symbolic composition over literal illustration.
# - If color was not strongly requested, keep the design black and gray or fine-line.
# """.strip()

def save_image_base64_to_local(image_base64: str, prefix: str) -> Dict[str, str]:
    image_bytes = base64.b64decode(image_base64)

    filename = f"{prefix}_{uuid.uuid4().hex}.png"
    file_path = OUTPUT_DIR / filename

    with open(file_path, "wb") as f:
        f.write(image_bytes)

    return {
        "filename": filename,
        "file_path": str(file_path),
        "url": output_url(filename),
    }


def call_image_method(method: Any, params: Dict[str, Any]) -> Any:
    signature = inspect.signature(method)
    accepts_extra_kwargs = any(
        parameter.kind == inspect.Parameter.VAR_KEYWORD
        for parameter in signature.parameters.values()
    )
    if accepts_extra_kwargs:
        call_params = dict(params)
    else:
        call_params = {
            name: value
            for name, value in params.items()
            if name in signature.parameters
        }

    rejected_params = set()
    while True:
        try:
            return method(**call_params)
        except Exception as exc:
            unknown_param = unknown_image_parameter(exc)
            if (
                not unknown_param
                or unknown_param not in call_params
                or unknown_param in rejected_params
            ):
                raise

            rejected_params.add(unknown_param)
            call_params = {
                name: value
                for name, value in call_params.items()
                if name != unknown_param
            }


def unknown_image_parameter(exc: Exception) -> Optional[str]:
    body = getattr(exc, "body", None)
    if isinstance(body, dict):
        error = body.get("error", body)
        if isinstance(error, dict):
            param = error.get("param")
            code = error.get("code")
            if code == "unknown_parameter" and isinstance(param, str):
                return param

            message = str(error.get("message", ""))
            match = re.search(r"Unknown parameter: ['\"]([^'\"]+)['\"]", message)
            if match:
                return match.group(1)

    match = re.search(r"Unknown parameter: ['\"]([^'\"]+)['\"]", str(exc))
    if match:
        return match.group(1)

    return None


def generate_image_to_local(prompt: str, size: str, prefix: str) -> Dict[str, str]:
    result = call_image_method(client.images.generate, {
        "model": IMAGE_MODEL,
        "prompt": prompt,
        "size": size,
        "quality": IMAGE_QUALITY,
        "n": 1,
        "output_format": "png",
        "background": "opaque",
    })

    if not result.data or not result.data[0].b64_json:
        raise HTTPException(status_code=500, detail="OpenAI did not return image data.")

    image_base64 = result.data[0].b64_json
    return save_image_base64_to_local(image_base64, prefix)


def edit_image_to_local(prompt: str, size: str, prefix: str, reference_paths: List[Path]) -> Dict[str, str]:
    open_files = []
    try:
        for reference_path in reference_paths:
            if not reference_path.exists():
                raise HTTPException(status_code=500, detail=f"Reference image missing: {reference_path.name}")
            open_files.append(open(reference_path, "rb"))

        result = call_image_method(client.images.edit, {
            "model": IMAGE_MODEL,
            "image": open_files,
            "prompt": prompt,
            "size": size,
            "quality": IMAGE_QUALITY,
            "n": 1,
            "output_format": "png",
            "background": "opaque",
        })
    finally:
        for open_file in open_files:
            open_file.close()

    if not result.data or not result.data[0].b64_json:
        raise HTTPException(status_code=500, detail="OpenAI did not return edited image data.")

    image_base64 = result.data[0].b64_json
    return save_image_base64_to_local(image_base64, prefix)
@app.post("/api/generate")
def generate_tattoo(req: GenerateRequest):
    answers = req.answers
    refinement_note = (req.refinement_note or "").strip()
    image_size = choose_image_size(answers.get("placement", ""))

    try:
        design_summary = create_design_brief(answers, image_size, refinement_note)
    except Exception:
        design_summary = {
            "story": answers.get("narrative", ""),
            "symbols": [answers.get("symbol", "")] if answers.get("symbol") else [],
            "emotionalTone": [answers.get("emotions", "")] if answers.get("emotions") else [],
            "energy": [answers.get("energy", "")] if answers.get("energy") else [],
            "styleDirection": [answers.get("styles", "")] if answers.get("styles") else [],
            "placement": answers.get("placement", ""),
            "mantra": answers.get("mantra", ""),
            "compositionAdvice": "Create a symbolic, readable, tattooable composition.",
        }

    flash_prompt = build_flash_prompt(answers, design_summary, image_size, refinement_note)
    mockup_prompt = build_mockup_prompt(answers, design_summary, image_size, refinement_note)

    try:
        generation_id = uuid.uuid4().hex
        flash_image = generate_image_to_local(flash_prompt, image_size, "flash")
        mockup_image = edit_image_to_local(mockup_prompt, image_size, "mockup", [Path(flash_image["file_path"])]) if req.include_mockup else None

        version = {
            "version": 1,
            "flash_filename": flash_image["filename"],
            "mockup_filename": mockup_image["filename"] if mockup_image else None,
            "flash_prompt": flash_prompt,
            "mockup_prompt": mockup_prompt,
            "revision_note": refinement_note,
        }
        manifest = {
            "generation_id": generation_id,
            "include_mockup": req.include_mockup,
            "image_size": image_size,
            "answers": answers,
            "design_summary": design_summary,
            "versions": [version],
        }
        save_manifest(manifest)

        return {
            "generation_id": generation_id,
            "version": 1,
            "image_size": image_size,
            "design_summary": design_summary,
            "flash_prompt": flash_prompt,
            "mockup_prompt": mockup_prompt,
            "flash_image_url": flash_image["url"] if mockup_image else "/outputs/" + flash_image["filename"],
            "mockup_image_url": mockup_image["url"] if mockup_image else None,
            "quality": IMAGE_QUALITY,
            "model": IMAGE_MODEL,
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/revise")
def revise_tattoo(req: ReviseRequest):
    revision_note = req.revision_note.strip()
    if not revision_note:
        raise HTTPException(status_code=400, detail="Revision note is required.")

    manifest = load_manifest(req.generation_id)
    current_version = latest_manifest_version(manifest)
    image_size = manifest.get("image_size") or choose_image_size(req.answers.get("placement", ""))
    design_summary = manifest.get("design_summary") or {
        "story": req.answers.get("narrative", ""),
        "symbols": [req.answers.get("symbol", "")] if req.answers.get("symbol") else [],
        "emotionalTone": [req.answers.get("emotions", "")] if req.answers.get("emotions") else [],
        "energy": [req.answers.get("energy", "")] if req.answers.get("energy") else [],
        "styleDirection": [req.answers.get("styles", "")] if req.answers.get("styles") else [],
        "placement": req.answers.get("placement", ""),
        "mantra": req.answers.get("mantra", ""),
        "compositionAdvice": "Create a symbolic, readable, tattooable composition.",
    }

    if not manifest.get("include_mockup", True):
        try:
            design_summary = create_design_brief(req.answers, image_size, revision_note)
        except Exception:
            design_summary = {**design_summary, "story": req.answers.get("narrative", "")}
    current_flash_path = OUTPUT_DIR / current_version["flash_filename"]
    flash_prompt = build_flash_revision_prompt(
        req.answers,
        design_summary,
        current_version.get("flash_prompt", ""),
        revision_note,
    )
    mockup_prompt = build_mockup_prompt(req.answers, design_summary, image_size, revision_note)

    try:
        revised_flash = edit_image_to_local(flash_prompt, image_size, "flash", [current_flash_path])
        revised_mockup = edit_image_to_local(mockup_prompt, image_size, "mockup", [Path(revised_flash["file_path"])]) if manifest.get("include_mockup", True) else None
        next_version_number = int(current_version.get("version", len(manifest.get("versions", [])))) + 1

        next_version = {
            "version": next_version_number,
            "design_summary": design_summary,
            "flash_filename": revised_flash["filename"],
            "mockup_filename": revised_mockup["filename"] if revised_mockup else None,
            "flash_prompt": flash_prompt,
            "mockup_prompt": mockup_prompt,
            "revision_note": revision_note,
        }
        manifest.setdefault("versions", []).append(next_version)
        manifest["answers"] = req.answers
        save_manifest(manifest)

        return {
            "generation_id": req.generation_id,
            "version": next_version_number,
            "image_size": image_size,
            "design_summary": design_summary,
            "flash_prompt": flash_prompt,
            "mockup_prompt": mockup_prompt,
            "flash_image_url": revised_flash["url"] if revised_mockup else "/outputs/" + revised_flash["filename"],
            "mockup_image_url": revised_mockup["url"] if revised_mockup else None,
            "quality": IMAGE_QUALITY,
            "model": IMAGE_MODEL,
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
