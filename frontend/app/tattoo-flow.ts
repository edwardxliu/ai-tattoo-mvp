import * as flow from "./tattoo-flow.mjs";

export type AnswerKey =
  | "narrative"
  | "symbol"
  | "emotions"
  | "energy"
  | "themes"
  | "styles"
  | "placement"
  | "includeAvoid"
  | "mantra"
  | "extra";

export type Question = {
  id: AnswerKey;
  title: string;
  helper: string;
  placeholder: string;
  required?: boolean;
  choices?: string[];
  multiSelect?: boolean;
  maxSelections?: number;
};

export type TattooAnswers = Record<AnswerKey, string>;

export type DesignSummary = {
  story?: string;
  symbols?: string[];
  emotionalTone?: string[];
  energy?: string[];
  styleDirection?: string[];
  placement?: string;
  mantra?: string;
  imageSize?: string;
  compositionAdvice?: string;
};

export const questions = flow.questions as Question[];
export const initialAnswers = flow.initialAnswers as TattooAnswers;
export const refinementPresets = flow.refinementPresets as string[];
export const splitToList = flow.splitToList as (value?: string) => string[];
export const localFallbackSummary = flow.localFallbackSummary as (answers: TattooAnswers) => DesignSummary;
export const localFallbackPrompt = flow.localFallbackPrompt as (
  answers: TattooAnswers,
  summary: DesignSummary,
  refinementNote: string,
) => string;
export const buildGeneratePayload = flow.buildGeneratePayload as (
  answers: TattooAnswers,
  refinementNote: string,
) => { answers: TattooAnswers; refinement_note: string };
export const buildRevisePayload = flow.buildRevisePayload as (
  generationId: string,
  answers: TattooAnswers,
  revisionNote: string,
) => { generation_id: string; answers: TattooAnswers; revision_note: string };
export const shouldRequestFollowUp = flow.shouldRequestFollowUp as (
  questionId: AnswerKey,
  followUpCount: number,
) => boolean;
