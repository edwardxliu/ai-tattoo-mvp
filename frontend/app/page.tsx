"use client";

import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  Download,
  Feather,
  Layers3,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Wand2,
} from "lucide-react";
import {
  buildGeneratePayload,
  buildRevisePayload,
  initialAnswers,
  localFallbackPrompt,
  localFallbackSummary,
  questions,
  refinementPresets,
  shouldRequestFollowUp,
  splitToList,
} from "./tattoo-flow";
import type { AnswerKey, DesignSummary, TattooAnswers } from "./tattoo-flow";

type ChatMessage = {
  role: "assistant" | "user" | "system";
  content: string;
};

type NextQuestionResponse = {
  should_follow_up: boolean;
  follow_up_question?: string;
  follow_up_reason?: string;
};

type GenerateResponse = {
  generation_id?: string;
  version?: number;
  image_size: string;
  design_summary: DesignSummary;
  flash_prompt?: string;
  mockup_prompt?: string;
  flash_image_url?: string | null;
  mockup_image_url?: string | null;
  quality?: string;
  model?: string;
};

/* Legacy inline flow moved to ./tattoo-flow.mjs.
const unusedQuestions = [
  {
    id: "narrative",
    required: true,
    title: "What moment, person, memory, or feeling do you want this tattoo to represent?",
    helper: "You don’t need to explain perfectly — even fragments or emotions are enough.",
    placeholder:
      "Example: Moving to a new country / My grandmother / Learning to love myself / A period of loneliness that changed me",
  },
  {
    id: "symbol",
    required: true,
    title: "If this story became a symbol, object, animal, or scene — what would it be?",
    helper: "Choose anything that instinctively comes to mind.",
    placeholder:
      "Example: moon, staircase, jellyfish, match flame, crane bird, thread, window, ocean, sword, wildflower",
    choices: ["Moon", "Staircase", "Jellyfish", "Crane bird", "Thread", "Window", "Ocean", "Sword", "Wildflower"],
  },
  {
    id: "emotions",
    required: true,
    title: "What emotions should the tattoo carry?",
    helper: "Choose 1–3 feelings.",
    placeholder: "Example: peace, grief, freedom, rebirth...",
    choices: ["Peace", "Grief", "Freedom", "Rebirth", "Protection", "Longing", "Resilience", "Softness", "Hope"],
    multiSelect: true,
    maxSelections: 3,
  },
  {
    id: "energy",
    required: true,
    title: "What kind of energy do you want the design to feel like?",
    helper: "Choose any that resonate.",
    placeholder: "Example: soft & delicate, quiet & mysterious...",
    choices: [
      "Soft & delicate",
      "Quiet & mysterious",
      "Dark & powerful",
      "Spiritual & symbolic",
      "Minimal & clean",
      "Dreamlike & surreal",
      "Raw & emotional",
      "Playful & lighthearted",
    ],
    multiSelect: true,
  },
  {
    id: "themes",
    title: "Are there any important themes connected to your life right now?",
    helper: "This helps connect the design to your current chapter.",
    placeholder: "Example: healing, family, identity, growth...",
    choices: ["Healing", "Family", "Identity", "Growth", "Love", "Loss", "Transformation", "Cultural roots", "Independence"],
    multiSelect: true,
  },
  {
    id: "styles",
    required: true,
    title: "What visual styles are you naturally drawn to?",
    helper: "Choose multiple if needed.",
    placeholder: "Example: fine line, abstract, surreal...",
    choices: [
      "Fine line",
      "Tiny symbolic",
      "Abstract",
      "Nature-inspired",
      "Mythology / folklore",
      "Geometric",
      "Handwritten / sketch-like",
      "Blackwork",
      "Surreal",
      "Minimalist",
    ],
    multiSelect: true,
  },
  {
    id: "placement",
    title: "Where on your body do you imagine this tattoo living?",
    helper: "Optional, but it helps the AI choose the right composition and image aspect ratio.",
    placeholder: "Example: wrist, spine, ribs, ankle, shoulder, behind ear, forearm, upper back",
    choices: ["Wrist", "Spine", "Ribs", "Ankle", "Shoulder", "Behind ear", "Forearm", "Upper back", "Collarbone"],
  },
  {
    id: "includeAvoid",
    title: "Is there anything you absolutely want to include — or avoid?",
    helper: "This can be symbols, shapes, animals, words, cultural elements, religious imagery, etc.",
    placeholder: "Example: include moon and flowers, avoid skulls, religious imagery, snakes, or heavy shading",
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
    title: "Anything else you want the artist or AI to understand about you?",
    helper: "Personality, lifestyle, memories, fears, dreams, music, aesthetics, or anything meaningful.",
    placeholder: "Example: I like quiet places, old songs, ocean air, and symbols that feel subtle rather than obvious.",
  },
];

const refinementPresets = [
  "Make it more minimal",
  "Make it darker",
  "Make it more delicate",
  "Make it more symbolic",
  "Make it more surreal",
  "Make it less literal",
];

const initialAnswers: TattooAnswers = {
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

function splitToList(value?: string) {
  return value
    ? value
        .split(/[，,、/;]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
}

function localFallbackSummary(answers: TattooAnswers): DesignSummary {
  return {
    story: answers.narrative || "A personal transformation story",
    symbols: splitToList(answers.symbol),
    emotionalTone: splitToList(answers.emotions),
    energy: splitToList(answers.energy),
    styleDirection: splitToList(answers.styles),
    placement: answers.placement || "Not specified",
    mantra: answers.mantra || "",
    compositionAdvice: "Create a symbolic tattoo flash design that feels personal, poetic, and tattooable.",
  };
}

function localFallbackPrompt(answers: TattooAnswers, summary: DesignSummary, refinementNote: string) {
  return `Create an original tattoo flash design on a clean white background.

Narrative layer: ${summary.story}
Symbolic layer: ${(summary.symbols || []).join(", ") || answers.symbol}
Emotional tone: ${(summary.emotionalTone || []).join(", ") || answers.emotions}
Energy: ${(summary.energy || []).join(", ") || answers.energy}
Visual style: ${(summary.styleDirection || []).join(", ") || answers.styles}
Placement/body flow: ${summary.placement || answers.placement || "not specified"}
Mantra: ${summary.mantra || answers.mantra || "not specified"}
Include / avoid: ${answers.includeAvoid || "none"}
Final refinement: ${refinementNote || "none"}

The result should be a meaningful symbolic tattoo reference, not a body mockup. No skin, no person, no watermark, no UI, no extra captions.`;
}
*/

export default function AITattooMvpPage() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<TattooAnswers>(initialAnswers);
  const [draft, setDraft] = useState("");
  const [pendingFollowUp, setPendingFollowUp] = useState<string | null>(null);
  const [followUpFor, setFollowUpFor] = useState<AnswerKey | null>(null);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [isThinking, setIsThinking] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRevising, setIsRevising] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [generationId, setGenerationId] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [backendPrompt, setBackendPrompt] = useState("");
  const [designSummary, setDesignSummary] = useState<DesignSummary | null>(null);
  const [selectedChoices, setSelectedChoices] = useState<string[]>([]);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [refinementNote, setRefinementNote] = useState("");
  const [revisionNote, setRevisionNote] = useState("");
  const [flashImageUrl, setFlashImageUrl] = useState<string | null>(null);
  const [mockupImageUrl, setMockupImageUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Let’s discover the symbol behind your story. I’ll ask a few thoughtful questions, and if something feels important but unclear, I may ask one gentle follow-up.",
    },
    {
      role: "assistant",
      content: `${questions[0].title}
${questions[0].helper}`,
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // current 必须放在所有使用它的 useEffect / 函数之前，否则会出现 current is not defined / used before declaration。
  const current = questions[step];
  const completed = step >= questions.length;
  const answeredCount = Object.values(answers).filter(Boolean).length;
  const progress = Math.round((Math.min(step + 1, questions.length) / questions.length) * 100);
  const localSummary = useMemo(() => designSummary || localFallbackSummary(answers), [answers, designSummary]);
  const promptPreview = useMemo(
    () => backendPrompt || localFallbackPrompt(answers, localSummary, refinementNote),
    [answers, backendPrompt, localSummary, refinementNote]
  );

  const scrollToBottom = () => {
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  const appendMessages = (next: ChatMessage[]) => {
    setMessages((prev) => [...prev, ...next]);
    scrollToBottom();
  };

  const askBackendForFollowUp = async (
    questionId: AnswerKey,
    questionTitle: string,
    answer: string,
    nextAnswers: TattooAnswers
  ): Promise<NextQuestionResponse> => {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
    const res = await fetch(`${apiBaseUrl}/api/next-question`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question_id: questionId, question: questionTitle, answer, answers: nextAnswers }),
    });

    if (!res.ok) return { should_follow_up: false };
    return res.json();
  };

  const moveToNextMainQuestion = (nextStep: number) => {
    const nextQuestion = questions[nextStep];
    const nextSelectedChoices = nextQuestion?.multiSelect ? splitToList(answers[nextQuestion.id]) : [];
    setStep(nextStep);
    setSelectedChoices(nextSelectedChoices);
    setDraft(nextSelectedChoices.join(", "));

    if (nextQuestion) {
      appendMessages([
        {
          role: "assistant",
          content: `${nextQuestion.title}
${nextQuestion.helper}`,
        },
      ]);
    } else {
      appendMessages([
        {
          role: "assistant",
          content:
            "I have enough to shape your symbolic direction. Review it first, add a final refinement if needed, then generate both views.",
        },
      ]);
    }
  };

  const toggleChoice = (choice: string) => {
    if (!current) return;

    if (!current.multiSelect) {
      void submitAnswer(choice);
      return;
    }

    setSelectedChoices((prev) => {
      const exists = prev.includes(choice);
      let next: string[];

      if (exists) {
        next = prev.filter((item) => item !== choice);
      } else {
        if (current.maxSelections && prev.length >= current.maxSelections) {
          return prev;
        }
        next = [...prev, choice];
      }

      setDraft(next.join(", "));
      return next;
    });
  };

  const addRefinementPreset = (preset: string) => {
    setRefinementNote((prev) => (prev ? `${prev}; ${preset}` : preset));
  };

  const submitAnswer = async (value?: string) => {
    const finalAnswer = (value ?? draft).trim();
    if (!finalAnswer || completed || isThinking) return;

    setDraft("");
    setErrorMessage("");
    setReviewConfirmed(false);

    if (pendingFollowUp && followUpFor) {
      const merged = `${answers[followUpFor]}
Follow-up: ${finalAnswer}`.trim();
      const nextAnswers = { ...answers, [followUpFor]: merged };
      setAnswers(nextAnswers);
      setPendingFollowUp(null);
      setFollowUpFor(null);
      appendMessages([{ role: "user", content: finalAnswer }]);
      moveToNextMainQuestion(step + 1);
      return;
    }

    if (!current) return;

    const nextAnswers = { ...answers, [current.id]: finalAnswer };
    setAnswers(nextAnswers);
    appendMessages([{ role: "user", content: finalAnswer }]);

    const shouldAskFollowUp = shouldRequestFollowUp(current.id, followUpCount);
    if (shouldAskFollowUp) {
      setIsThinking(true);
      try {
        const result = await askBackendForFollowUp(current.id, current.title, finalAnswer, nextAnswers);
        if (result.should_follow_up && result.follow_up_question) {
          setPendingFollowUp(result.follow_up_question);
          setFollowUpFor(current.id);
          setFollowUpCount((count) => count + 1);
          appendMessages([
            {
              role: "assistant",
              content: result.follow_up_question,
            },
          ]);
          return;
        }
      } catch (error) {
        console.warn("Follow-up check failed. Continue fixed flow.", error);
      } finally {
        setIsThinking(false);
      }
    }

    setIsThinking(false);
    moveToNextMainQuestion(step + 1);
  };

  const generateFromBackend = async () => {
    setIsGenerating(true);
    setHasGenerated(false);
    setGenerationId(null);
    setVersion(0);
    setFlashImageUrl(null);
    setMockupImageUrl(null);
    setRevisionNote("");
    setErrorMessage("");

    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

      const res = await fetch(`${apiBaseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildGeneratePayload(answers, refinementNote)),
      });

      const rawText = await res.text();

      let data: GenerateResponse | { detail?: string } | null = null;

      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        throw new Error(
          `后端返回了非 JSON 内容：${rawText.slice(0, 300) || "空响应"}`
        );
      }

      if (!res.ok) {
        throw new Error(
          (data as { detail?: string })?.detail ||
            `请求失败：HTTP ${res.status}`
        );
      }

      const okData = data as GenerateResponse;
      setGenerationId(okData.generation_id || null);
      setVersion(okData.version || 1);
      setFlashImageUrl(okData.flash_image_url || null);
      setMockupImageUrl(okData.mockup_image_url || null);
      setBackendPrompt(okData.flash_prompt || "");
      setDesignSummary({ ...(okData.design_summary || {}), imageSize: okData.image_size });
      setHasGenerated(true);
    } catch (error) {
      console.error(error);
      setErrorMessage(error instanceof Error ? error.message : "生成失败，请检查后端服务。");
    } finally {
      setIsGenerating(false);
    }
  };

  const reviseFromBackend = async () => {
    const finalRevisionNote = revisionNote.trim();
    if (!generationId || !finalRevisionNote || isGenerating || isRevising) return;

    setIsRevising(true);
    setErrorMessage("");

    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

      const res = await fetch(`${apiBaseUrl}/api/revise`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildRevisePayload(generationId, answers, finalRevisionNote)),
      });

      const rawText = await res.text();
      let data: GenerateResponse | { detail?: string } | null = null;

      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        throw new Error(`Backend returned non-JSON content: ${rawText.slice(0, 300) || "empty response"}`);
      }

      if (!res.ok) {
        throw new Error((data as { detail?: string })?.detail || `Request failed: HTTP ${res.status}`);
      }

      const okData = data as GenerateResponse;
      setGenerationId(okData.generation_id || generationId);
      setVersion(okData.version || version + 1);
      setFlashImageUrl(okData.flash_image_url || null);
      setMockupImageUrl(okData.mockup_image_url || null);
      setBackendPrompt(okData.flash_prompt || "");
      setDesignSummary({ ...(okData.design_summary || {}), imageSize: okData.image_size });
      setHasGenerated(true);
      setRevisionNote("");
    } catch (error) {
      console.error(error);
      setErrorMessage(error instanceof Error ? error.message : "Revision failed. Please check the backend service.");
    } finally {
      setIsRevising(false);
    }
  };

  const resetAll = () => {
    setStep(0);
    setAnswers(initialAnswers);
    setDraft("");
    setPendingFollowUp(null);
    setFollowUpFor(null);
    setFollowUpCount(0);
    setIsThinking(false);
    setIsGenerating(false);
    setIsRevising(false);
    setHasGenerated(false);
    setGenerationId(null);
    setVersion(0);
    setBackendPrompt("");
    setDesignSummary(null);
    setSelectedChoices([]);
    setReviewConfirmed(false);
    setRefinementNote("");
    setRevisionNote("");
    setFlashImageUrl(null);
    setMockupImageUrl(null);
    setErrorMessage("");
    setMessages([
      {
        role: "assistant",
        content:
          "Let’s discover the symbol behind your story. I’ll ask a few thoughtful questions, and if something feels important but unclear, I may ask one gentle follow-up.",
      },
      {
        role: "assistant",
        content: `${questions[0].title}
${questions[0].helper}`,
      },
    ]);
  };

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-50">
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute left-[-10%] top-[-15%] h-96 w-96 rounded-full bg-purple-500/20 blur-3xl" />
        <div className="absolute bottom-[-20%] right-[-10%] h-[32rem] w-[32rem] rounded-full bg-cyan-500/10 blur-3xl" />
      </div>

      <section className="relative mx-auto flex min-h-screen max-w-7xl flex-col gap-6 px-5 py-6 lg:px-8">
        <header className="flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/[0.04] p-5 shadow-2xl shadow-black/30 backdrop-blur md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-neutral-300">
              <Sparkles className="h-3.5 w-3.5" />
              Symbol Discovery MVP
            </div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-4xl">Discover the symbol behind your story</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-neutral-300">
              A guided, semi-intelligent tattoo discovery flow that turns memory, emotion, and personal philosophy into a symbolic tattoo reference.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-black/20 p-2 text-center text-xs text-neutral-300">
            <div className="rounded-xl bg-white/5 px-4 py-3">
              <div className="text-lg font-semibold text-white">{answeredCount}</div>
              <div>answers</div>
            </div>
            <div className="rounded-xl bg-white/5 px-4 py-3">
              <div className="text-lg font-semibold text-white">{questions.length}</div>
              <div>questions</div>
            </div>
            <div className="rounded-xl bg-white/5 px-4 py-3">
              <div className="text-lg font-semibold text-white">{localSummary.imageSize || "auto"}</div>
              <div>size</div>
            </div>
          </div>
        </header>

        <div className="grid flex-1 gap-6 lg:grid-cols-[1.12fr_0.88fr]">
          <section className="flex min-h-[720px] flex-col overflow-hidden rounded-3xl border border-white/10 bg-neutral-900/70 shadow-2xl shadow-black/30 backdrop-blur">
            <div className="border-b border-white/10 p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-neutral-950">
                    <MessageCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-semibold">Guided discovery</h2>
                    <p className="text-sm text-neutral-400">Fixed core flow + gentle AI follow-up when needed</p>
                  </div>
                </div>
                <button onClick={resetAll} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm text-neutral-300 transition hover:bg-white/10">
                  <RotateCcw className="h-4 w-4" />
                  Reset
                </button>
              </div>

              <div className="mt-5">
                <div className="mb-2 flex justify-between text-xs text-neutral-400">
                  <span>Progress</span>
                  <span>{Math.min(progress, 100)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div className="h-full rounded-full bg-white" initial={{ width: 0 }} animate={{ width: `${Math.min(progress, 100)}%` }} />
                </div>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              <AnimatePresence initial={false}>
                {messages.map((message, index) => (
                  <motion.div
                    key={`${message.role}-${index}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[82%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-6 ${
                        message.role === "user"
                          ? "bg-white text-neutral-950"
                          : message.role === "system"
                            ? "border border-amber-400/20 bg-amber-400/10 text-amber-100"
                            : "border border-white/10 bg-white/5 text-neutral-100"
                      }`}
                    >
                      {message.content}
                    </div>
                  </motion.div>
                ))}
                {isThinking && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-start">
                    <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-neutral-300">Thinking about whether one more question would help...</div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div ref={chatEndRef} />
            </div>

            <div className="border-t border-white/10 p-5">
              {!completed ? (
                <div className="space-y-4">
                  <div>
                    <div className="mb-2 flex items-center gap-2 text-sm font-medium text-white">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs text-neutral-950">{pendingFollowUp ? "＋" : step + 1}</span>
                      {pendingFollowUp || current?.title}
                    </div>
                    <p className="text-xs leading-5 text-neutral-400">{pendingFollowUp ? "A small follow-up to make the symbol feel more personal." : current?.helper}</p>
                  </div>

                  {!pendingFollowUp && current?.choices && (
                    <div className="flex flex-wrap gap-2">
                      {current.choices.map((choice) => {
                        const active = current.multiSelect ? selectedChoices.includes(choice) : false;
                        return (
                          <button
                            key={choice}
                            onClick={() => toggleChoice(choice)}
                            className={`rounded-full border px-3 py-1.5 text-xs transition ${
                              active ? "border-white bg-white text-neutral-950" : "border-white/10 bg-white/5 text-neutral-200 hover:bg-white hover:text-neutral-950"
                            }`}
                          >
                            {choice}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-col gap-3 md:flex-row">
                    <textarea
                      value={draft}
                      onChange={(event) => setDraft(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void submitAnswer();
                      }}
                      placeholder={pendingFollowUp || current?.placeholder}
                      rows={3}
                      className="min-h-24 flex-1 resize-none rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none placeholder:text-neutral-500 focus:border-white/30"
                    />
                    <button
                      onClick={() => void submitAnswer()}
                      disabled={!draft.trim() || isThinking}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40 md:w-32"
                    >
                      Continue
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : !reviewConfirmed ? (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-semibold">Review your symbolic direction</h3>
                    <p className="mt-1 text-sm text-neutral-400">Before generating, confirm the direction or add one final refinement.</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {refinementPresets.map((preset) => (
                      <button
                        key={preset}
                        onClick={() => addRefinementPreset(preset)}
                        className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-neutral-200 transition hover:bg-white hover:text-neutral-950"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <textarea
                    value={refinementNote}
                    onChange={(event) => setRefinementNote(event.target.value)}
                    rows={3}
                    placeholder="Optional: add a final note before generating. Example: Make it subtle, poetic, and less literal."
                    className="min-h-24 w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none placeholder:text-neutral-500 focus:border-white/30"
                  />

                  <button onClick={() => setReviewConfirmed(true)} className="rounded-2xl bg-white px-5 py-3 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200">
                    Looks good, continue
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h3 className="font-semibold">Direction confirmed</h3>
                      <p className="mt-1 text-sm text-neutral-400">Now generate both the tattoo flash and the body placement mockup.</p>
                    </div>
                    <button
                      onClick={generateFromBackend}
                      disabled={isGenerating || isRevising}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-60"
                    >
                      <Wand2 className="h-4 w-4" />
                      {isGenerating ? "Generating..." : "Generate both views"}
                    </button>
                  </div>
                  {errorMessage && <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{errorMessage}</div>}
                </div>
              )}
            </div>
          </section>

          <aside className="flex min-h-[720px] flex-col gap-6">
            <section className="rounded-3xl border border-white/10 bg-neutral-900/70 p-5 shadow-2xl shadow-black/30 backdrop-blur">
              <div className="mb-4 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10">
                  <Feather className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-semibold">Your symbolic direction</h2>
                  <p className="text-sm text-neutral-400">A design summary card for the artist and image model</p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="mb-1 text-xs uppercase tracking-[0.18em] text-neutral-500">Story</div>
                  <p className="text-sm leading-6 text-neutral-100">{localSummary.story || answers.narrative || "Waiting for your story..."}</p>
                </div>

                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <SummaryPill title="Symbols" values={localSummary.symbols} fallback={answers.symbol} />
                  <SummaryPill title="Emotions" values={localSummary.emotionalTone} fallback={answers.emotions} />
                  <SummaryPill title="Energy" values={localSummary.energy} fallback={answers.energy} />
                  <SummaryPill title="Style" values={localSummary.styleDirection} fallback={answers.styles} />
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="mb-1 text-xs uppercase tracking-[0.18em] text-neutral-500">Mantra</div>
                  <p className="text-sm leading-6 text-neutral-100">{localSummary.mantra || answers.mantra || "Waiting for the inner sentence..."}</p>
                </div>

                {refinementNote && (
                  <div className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4">
                    <div className="mb-1 text-xs uppercase tracking-[0.18em] text-amber-300/70">Final refinement</div>
                    <p className="text-sm leading-6 text-amber-50">{refinementNote}</p>
                  </div>
                )}

                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="mb-1 text-xs uppercase tracking-[0.18em] text-neutral-500">Placement</div>
                    <p className="text-sm text-neutral-100">{localSummary.placement || answers.placement || "Not specified"}</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <div className="mb-1 text-xs uppercase tracking-[0.18em] text-neutral-500">Image size</div>
                    <p className="text-sm text-neutral-100">{localSummary.imageSize || "Chosen after generation"}</p>
                  </div>
                </div>
              </div>
            </section>

            <section className="flex-1 rounded-3xl border border-white/10 bg-neutral-900/70 p-5 shadow-2xl shadow-black/30 backdrop-blur">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-semibold">Generated views</h2>
                    <p className="text-sm text-neutral-400">
                      Tattoo flash + body placement mockup{version ? ` · Version ${version}` : ""}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <ResultCard title="Tattoo Flash" imageUrl={flashImageUrl} isGenerating={isGenerating} placeholder="White-background tattoo reference for the artist." />
                <ResultCard title="Body Placement Mockup" imageUrl={mockupImageUrl} isGenerating={isGenerating} placeholder="A realistic preview on the intended body area." />
              </div>

              {hasGenerated && generationId && (
                <div className="mt-4 rounded-3xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="mb-3">
                    <h3 className="text-sm font-semibold">Refine this version</h3>
                    <p className="mt-1 text-xs leading-5 text-neutral-400">
                      Describe one change. The backend will revise the flash first, then create a matching mockup from that revised flash.
                    </p>
                  </div>
                  <textarea
                    value={revisionNote}
                    onChange={(event) => setRevisionNote(event.target.value)}
                    rows={3}
                    placeholder="Example: Make the moon smaller, keep the thread delicate, and leave more negative space."
                    className="min-h-24 w-full resize-none rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none placeholder:text-neutral-500 focus:border-white/30"
                  />
                  <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <p className="text-xs text-neutral-500">Creates version {version + 1} from the current tattoo flash.</p>
                    <button
                      onClick={() => void reviseFromBackend()}
                      disabled={!revisionNote.trim() || isGenerating || isRevising}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-medium text-neutral-950 transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Wand2 className="h-4 w-4" />
                      {isRevising ? "Creating revision..." : "Create new version"}
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-4 rounded-3xl border border-white/10 bg-black/30 p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.2em] text-neutral-500">
                  <Layers3 className="h-3.5 w-3.5" />
                  Flash Prompt
                </div>
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap text-xs leading-5 text-neutral-300">{promptPreview}</pre>
              </div>
            </section>
          </aside>
        </div>
      </section>
    </main>
  );
}

function SummaryPill({ title, values, fallback }: { title: string; values?: string[]; fallback?: string }) {
  const list = values?.length ? values : splitToList(fallback);
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="mb-2 text-xs uppercase tracking-[0.18em] text-neutral-500">{title}</div>
      {list.length ? (
        <div className="flex flex-wrap gap-1.5">
          {list.slice(0, 5).map((item) => (
            <span key={item} className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-neutral-100">
              {item}
            </span>
          ))}
        </div>
      ) : (
        <div className="text-sm text-neutral-600">Waiting...</div>
      )}
    </div>
  );
}

function ResultCard({ title, imageUrl, isGenerating, placeholder }: { title: string; imageUrl: string | null; isGenerating: boolean; placeholder: string }) {
  return (
    <div className="rounded-3xl border border-white/10 bg-white p-4 text-neutral-950">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="text-sm font-medium text-neutral-700">{title}</div>
        <a
          href={imageUrl || undefined}
          download
          className={`inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-600 transition ${
            imageUrl ? "hover:bg-neutral-100" : "pointer-events-none opacity-40"
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          Download
        </a>
      </div>

      <div className="flex h-[360px] items-center justify-center overflow-hidden rounded-2xl bg-neutral-100 text-center text-neutral-500">
        {isGenerating ? (
          <div className="flex flex-col items-center justify-center px-6">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
              className="mb-4 h-10 w-10 rounded-full border-2 border-neutral-300 border-t-neutral-900"
            />
            <p className="text-sm font-medium">Generating...</p>
          </div>
        ) : imageUrl ? (
          <motion.img initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} src={imageUrl} alt={title} className="h-full w-full object-contain" />
        ) : (
          <div className="px-6">
            <Wand2 className="mx-auto mb-3 h-8 w-8" />
            <p className="text-sm font-medium">Waiting for generation</p>
            <p className="mt-1 text-xs">{placeholder}</p>
          </div>
        )}
      </div>
    </div>
  );
}
