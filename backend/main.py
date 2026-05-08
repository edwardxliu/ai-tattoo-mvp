import base64
import json
import os
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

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

if not OPENAI_API_KEY:
    raise RuntimeError("缺少 OPENAI_API_KEY，请在 backend/.env 中配置。")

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
    ],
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
    用 Chat Completions 做轻量 JSON 输出。
    如果你后面切 Responses API，也可以把这个函数单独替换掉。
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
    """
    按身体部位选择画幅。
    这些尺寸都满足 gpt-image-2 的常见安全约束。
    """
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
        "小臂",
        "手臂",
        "脊柱",
        "脊背",
        "肋骨",
        "脚踝",
        "小腿",
    ]

    landscape_keywords = [
        "shoulder",
        "upper back",
        "back",
        "collarbone",
        "chest",
        "肩",
        "肩膀",
        "上背",
        "背部",
        "锁骨",
        "胸口",
    ]

    square_keywords = [
        "wrist",
        "behind ear",
        "ear",
        "hand",
        "neck",
        "手腕",
        "耳后",
        "耳朵",
        "手背",
        "脖子",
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
    防止文本模型失败时中断流程。
    只对核心问题做非常轻量的本地启发式追问。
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
Use this visual direction: {style_direction or answers.get("styles", "fine line, symbolic, minimal")}.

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
- Style: {style_direction or answers.get("styles", "fine line, symbolic, minimal")}
- Placement: {placement}
- Refinement: {refinement_note or "none"}

Mockup requirements:
- Show the tattoo placed naturally on the specified body area.
- Use a clean, neutral, tasteful body crop.
- Focus on the relevant area only; do not show a full person if unnecessary.
- Keep the tattoo scale realistic.
- The tattoo should feel visually consistent with the symbolic concept.
- No watermark, no UI, no text overlays.
- Keep the overall aesthetic refined and premium.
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

def generate_image_to_local(prompt: str, size: str, prefix: str) -> str:
    result = client.images.generate(
        model=IMAGE_MODEL,
        prompt=prompt,
        size=size,
        quality=IMAGE_QUALITY,
        n=1,
        output_format="png",
        background="opaque",
    )

    if not result.data or not result.data[0].b64_json:
        raise HTTPException(status_code=500, detail="OpenAI 没有返回图片数据。")

    image_base64 = result.data[0].b64_json
    image_bytes = base64.b64decode(image_base64)

    filename = f"{prefix}_{uuid.uuid4().hex}.png"
    file_path = OUTPUT_DIR / filename

    with open(file_path, "wb") as f:
        f.write(image_bytes)

    #return f"http://localhost:8000/outputs/{filename}"
    return f"{API_PUBLIC_BASE_URL}/outputs/{filename}"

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
        flash_image_url = generate_image_to_local(flash_prompt, image_size, "flash")
        mockup_image_url = generate_image_to_local(mockup_prompt, image_size, "mockup")

        return {
            "image_size": image_size,
            "design_summary": design_summary,
            "flash_prompt": flash_prompt,
            "mockup_prompt": mockup_prompt,
            "flash_image_url": flash_image_url,
            "mockup_image_url": mockup_image_url,
            "quality": IMAGE_QUALITY,
            "model": IMAGE_MODEL,
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))