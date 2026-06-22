export const questions = [
  {
    id: "narrative",
    required: true,
    title: "What moment, person, memory, or feeling do you want this tattoo to represent?",
    helper: "Fragments are enough. Start with the part of the story that still feels alive.",
    placeholder:
      "Example: Moving to a new country / My grandmother / Learning to love myself / A quiet reset after a difficult year",
  },
  {
    id: "symbol",
    required: true,
    title: "If this story became a symbol, object, or scene, what would it be?",
    helper: "Choose anything that instinctively comes to mind. It can be literal or abstract.",
    placeholder: "Example: moon, staircase, thread, window, ocean, wildflower, match flame",
    choices: ["Moon", "Thread", "Window", "Ocean", "Wildflower", "Staircase", "Match flame", "Crane bird"],
  },
  {
    id: "emotions",
    required: true,
    title: "What emotions should the tattoo carry?",
    helper: "Choose 1 to 3 feelings.",
    placeholder: "Example: peace, grief, freedom, rebirth...",
    choices: ["Peace", "Grief", "Freedom", "Rebirth", "Protection", "Longing", "Resilience", "Softness", "Hope"],
    multiSelect: true,
    maxSelections: 3,
  },
  {
    id: "energy",
    required: true,
    title: "What energy and visual style should the design have?",
    helper: "Choose any that resonate. The default direction is minimal, symbolic, and tattooable.",
    placeholder: "Example: minimal fine-line, soft and delicate, tiny symbolic...",
    choices: [
      "Minimal & fine-line",
      "Tiny symbolic",
      "Soft & delicate",
      "Quiet & mysterious",
      "Spiritual & symbolic",
      "Abstract & restrained",
      "Nature-inspired",
      "Geometric",
      "Surreal but subtle",
      "Blackwork, but light",
    ],
    multiSelect: true,
  },
  {
    id: "placement",
    title: "Where on your body do you imagine this tattoo living?",
    helper: "This helps choose the image aspect ratio and the way the design flows.",
    placeholder: "Example: wrist, spine, ribs, ankle, shoulder, behind ear, forearm, upper back",
    choices: ["Wrist", "Spine", "Ribs", "Ankle", "Shoulder", "Behind ear", "Forearm", "Upper back", "Collarbone"],
  },
  {
    id: "includeAvoid",
    title: "Is there anything you absolutely want to include or avoid?",
    helper: "This can be symbols, shapes, animals, words, cultural elements, religious imagery, or shading level.",
    placeholder: "Example: include moon and flowers, avoid skulls, snakes, heavy shading, or visible text",
  },
  {
    id: "mantra",
    required: true,
    title: "If your tattoo could whisper one sentence to you for the rest of your life, what would it say?",
    helper: "This gives the design its inner voice. It does not have to appear as text in the tattoo.",
    placeholder: "Example: You survived. / Keep becoming. / Nothing stays still. / You are still here.",
  },
  {
    id: "extra",
    title: "Anything else you want the artist or AI to understand before designing?",
    helper: "Optional. Add personality, memories, visual references, lifestyle, or final nuance.",
    placeholder: "Example: I like quiet places, old songs, ocean air, and symbols that feel subtle rather than obvious.",
  },
];

export const initialAnswers = {
  narrative: "",
  symbol: "",
  emotions: "",
  energy: "",
  themes: "",
  styles: "",
  placement: "",
  includeAvoid: "",
  mantra: "",
  extra: "",
};

export const refinementPresets = [
  "Make it more minimal",
  "Make it darker",
  "Make it more delicate",
  "Make it more symbolic",
  "Make it more surreal",
  "Make it less literal",
];

export function splitToList(value) {
  return value
    ? value
        .split(/[,，、;]/)
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

export function localFallbackSummary(answers) {
  const energyList = splitToList(answers.energy);
  const styleList = splitToList(answers.styles || answers.energy);

  return {
    story: answers.narrative || "A personal transformation story",
    symbols: splitToList(answers.symbol),
    emotionalTone: splitToList(answers.emotions),
    energy: energyList,
    styleDirection: styleList,
    placement: answers.placement || "Not specified",
    mantra: answers.mantra || "",
    compositionAdvice: "Create a minimal symbolic tattoo flash design that feels personal, poetic, and tattooable.",
  };
}

export function localFallbackPrompt(answers, summary, refinementNote) {
  return `Create an original minimal symbolic tattoo flash design on a clean white background.

Narrative layer: ${summary.story}
Symbolic layer: ${(summary.symbols || []).join(", ") || answers.symbol}
Emotional tone: ${(summary.emotionalTone || []).join(", ") || answers.emotions}
Energy and style: ${(summary.energy || []).join(", ") || answers.energy}
Visual style: ${(summary.styleDirection || []).join(", ") || "minimal fine-line, restrained, symbolic"}
Placement/body flow: ${summary.placement || answers.placement || "not specified"}
Mantra: ${summary.mantra || answers.mantra || "not specified"}
Include / avoid: ${answers.includeAvoid || "none"}
Final refinement: ${refinementNote || "none"}

The result should be a meaningful symbolic tattoo reference, not a body mockup. No skin, no person, no watermark, no UI, no extra captions.`;
}

export function buildGeneratePayload(answers, refinementNote) {
  return {
    answers,
    refinement_note: refinementNote,
  };
}

export function buildRevisePayload(generationId, answers, revisionNote) {
  return {
    generation_id: generationId,
    answers,
    revision_note: revisionNote,
  };
}

export function shouldRequestFollowUp(questionId, followUpCount) {
  return followUpCount < 1 && ["narrative", "symbol", "emotions", "mantra"].includes(questionId);
}
