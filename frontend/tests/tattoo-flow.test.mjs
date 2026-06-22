import assert from "node:assert/strict";
import test from "node:test";

import {
  buildGeneratePayload,
  buildRevisePayload,
  initialAnswers,
  questions,
  shouldRequestFollowUp,
  splitToList,
} from "../app/tattoo-flow.mjs";

test("questionnaire has eight focused main questions", () => {
  assert.equal(questions.length, 8);
  assert.deepEqual(
    questions.map((question) => question.id),
    ["narrative", "symbol", "emotions", "energy", "placement", "includeAvoid", "mantra", "extra"],
  );
});

test("combined energy question defaults toward minimal tattoo direction", () => {
  const energyQuestion = questions.find((question) => question.id === "energy");

  assert.ok(energyQuestion);
  assert.match(energyQuestion.title, /energy.*style/i);
  assert.ok(energyQuestion.multiSelect);
  assert.ok(energyQuestion.choices.some((choice) => /minimal/i.test(choice)));
  assert.ok(energyQuestion.choices.some((choice) => /fine.?line/i.test(choice)));
});

test("splitToList handles comma, Chinese comma, Japanese comma, and semicolon separators", () => {
  assert.deepEqual(splitToList("Peace, Rebirth，Hope、Softness; Quiet"), [
    "Peace",
    "Rebirth",
    "Hope",
    "Softness",
    "Quiet",
  ]);
});

test("payload helpers preserve answers and notes", () => {
  const answers = {
    ...initialAnswers,
    narrative: "A quiet personal reset",
    symbol: "Moon and thread",
  };

  assert.deepEqual(buildGeneratePayload(answers, "Make it softer"), {
    answers,
    refinement_note: "Make it softer",
  });

  assert.deepEqual(buildRevisePayload("gen_123", answers, "Make the moon smaller"), {
    generation_id: "gen_123",
    answers,
    revision_note: "Make the moon smaller",
  });
});

test("follow-up checks are limited to one high-value question across the flow", () => {
  assert.equal(shouldRequestFollowUp("narrative", 0), true);
  assert.equal(shouldRequestFollowUp("symbol", 0), true);
  assert.equal(shouldRequestFollowUp("placement", 0), false);
  assert.equal(shouldRequestFollowUp("mantra", 1), false);
});
