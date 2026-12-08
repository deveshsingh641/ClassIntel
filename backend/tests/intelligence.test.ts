import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeSentiment,
  batchSentiment,
  extractTopics,
  batchTopicExtraction,
  generateSuggestions,
  polishFeedback,
  isDoubtOrQuestion,
  generateDoubtReplies,
  generateQuizFromText,
} from "../intelligence";

describe("intelligence heuristic engine", () => {
  describe("analyzeSentiment & batchSentiment", () => {
    it("handles empty or whitespace input cleanly as neutral", () => {
      const res = analyzeSentiment("   ");
      assert.equal(res.sentiment, "neutral");
      assert.equal(res.polarity, 0);
      assert.equal(res.confidence, 0);
      assert.deepEqual(res.keywords, []);
    });

    it("detects positive educational feedback", () => {
      const res = analyzeSentiment(
        "Excellent and engaging lectures with clear explanations and practical demos!"
      );
      assert.equal(res.sentiment, "positive");
      assert.ok(res.polarity > 0);
      assert.ok(res.keywords.length > 0);
      assert.ok(res.scores.positive > res.scores.negative);
    });

    it("detects negative educational feedback", () => {
      const res = analyzeSentiment(
        "The class was boring, monotone, rushed, and very confusing."
      );
      assert.equal(res.sentiment, "negative");
      assert.ok(res.polarity < 0);
      assert.ok(res.scores.negative > res.scores.positive);
    });

    it("computes batch sentiment aggregates accurately", () => {
      const batch = batchSentiment([
        "Excellent and clear teaching!",
        "Boring and confusing class.",
        "Good supportive instructor.",
        "   ",
      ]);
      assert.equal(batch.aggregate.total, 3);
      assert.equal(batch.aggregate.positive, 2);
      assert.equal(batch.aggregate.negative, 1);
      assert.equal(batch.aggregate.neutral, 0);
      assert.ok(Math.abs((batch.aggregate.positivePercent + batch.aggregate.negativePercent + batch.aggregate.neutralPercent) - 100) <= 0.2);
    });
  });

  describe("extractTopics & batchTopicExtraction", () => {
    it("identifies pace, clarity, and practical examples topics", () => {
      const res = extractTopics(
        "The pace was too fast and the explanation was unclear without real world examples."
      );
      const topicIds = res.topics.map((t) => t.topic);
      assert.ok(topicIds.includes("pace"));
      assert.ok(topicIds.includes("clarity"));
      assert.ok(topicIds.includes("examples"));
    });

    it("aggregates topic frequencies across feedback batches", () => {
      const batch = batchTopicExtraction([
        "Needs more practical examples during lecture",
        "Real world examples helped a lot, pace was great",
      ]);
      assert.equal(batch.totalFeedback, 2);
      const examplesTopic = batch.frequency.find((f) => f.topic === "examples");
      assert.ok(examplesTopic);
      assert.equal(examplesTopic.count, 2);
    });
  });

  describe("polishFeedback", () => {
    it("returns empty or whitespace feedback unchanged", () => {
      assert.equal(polishFeedback("   "), "   ");
    });

    it("expands known short phrases cleanly", () => {
      const polished = polishFeedback("good class!");
      assert.match(polished, /well-organized/i);
    });

    it("does NOT invert positive praise mentioning clear or practical examples into negative improvement complaints", () => {
      const praise = "Very clear teaching with great practical examples";
      const polished = polishFeedback(praise);
      assert.ok(!polished.startsWith("While the course content is comprehensive, I believe the class experience could be enhanced"));
      assert.match(polished, /clear/i);
      assert.match(polished, /\.$/);
    });

    it("rewrites negative critique into constructive suggestions", () => {
      const critique = "The lecture is too fast and confusing without slides";
      const polished = polishFeedback(critique);
      assert.match(polished, /could be enhanced by/i);
      assert.match(polished, /pacing/i);
      assert.match(polished, /clearer explanations/i);
    });
  });

  describe("doubts & suggestions & quiz generation", () => {
    it("distinguishes questions/doubts from statements", () => {
      assert.equal(isDoubtOrQuestion("How does normalization reduce redundancy in SQL?"), true);
      assert.equal(isDoubtOrQuestion("Explain binary search time complexity"), true);
      assert.equal(isDoubtOrQuestion("Great session today, really enjoyed it."), false);
    });

    it("generates domain-relevant suggestions and avoids empty crashes", () => {
      const emptyResult = generateSuggestions([]);
      assert.deepEqual(emptyResult.suggestions, []);

      const activeResult = generateSuggestions([
        "Too fast during the normalization examples",
        "Need more practical SQL examples and lecture slides",
      ], "Prof. Rao", "DBMS");
      assert.ok(activeResult.suggestions.length > 0);
      assert.match(activeResult.summary, /Prof\. Rao/);
    });

    it("generates topic-aware doubt replies (up to 3)", () => {
      const replies = generateDoubtReplies("Can you explain SQL join optimization for the upcoming exam?");
      assert.equal(replies.length, 3);
      for (const r of replies) {
        assert.equal(typeof r, "string");
        assert.ok(r.trim().length > 20);
      }
    });

    it("generates valid MCQ quiz structures for subject text and generic text", () => {
      const sqlQuestions = generateQuizFromText("DBMS Indexing", "B-Tree and SQL query optimization");
      assert.ok(sqlQuestions.length >= 3);
      for (const q of sqlQuestions) {
        assert.ok(q.question.length > 5);
        assert.ok(Array.isArray(q.options) && q.options.length === 4);
        assert.ok(q.correctAnswer >= 0 && q.correctAnswer < q.options.length);
        assert.ok(q.points > 0);
      }

      const genericQuestions = generateQuizFromText(
        "Thermodynamics Notes",
        "Entropy measures disorder in an isolated thermodynamic system across reversible transitions."
      );
      assert.ok(genericQuestions.length >= 3);
    });

    it("handles sentiment negation windowing and subject-agnostic study doubt replies", () => {
      const negated = analyzeSentiment("The session was not good and not helpful at all.");
      assert.equal(negated.sentiment, "negative");
      assert.ok(negated.polarity < 0);

      const notesReplies = generateDoubtReplies("How should I organize my lecture notes for thermodynamics?");
      assert.equal(notesReplies.length, 3);
      for (const r of notesReplies) {
        assert.ok(!/data analytics|Python\/R/i.test(r));
      }

      const praisedPace = batchTopicExtraction([
        "Excellent lecture pace, clear explanations, and wonderful practical examples!",
      ]);
      assert.ok(praisedPace.frequency.length >= 1);
      const emptySuggestions = generateSuggestions(["   "]);
      assert.deepEqual(emptySuggestions.suggestions, []);
    });
  });
});
