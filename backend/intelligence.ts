// Academic feedback analysis and student performance heuristic engine


const STOPWORDS = new Set([
  "i", "me", "my", "myself", "we", "our", "ours", "ourselves", "you", "your",
  "yours", "yourself", "yourselves", "he", "him", "his", "himself", "she", "her",
  "hers", "herself", "it", "its", "itself", "they", "them", "their", "theirs",
  "themselves", "what", "which", "who", "whom", "this", "that", "these", "those",
  "am", "is", "are", "was", "were", "be", "been", "being", "have", "has", "had",
  "having", "do", "does", "did", "doing", "a", "an", "the", "and", "but", "if",
  "or", "because", "as", "until", "while", "of", "at", "by", "for", "with",
  "about", "against", "between", "through", "during", "before", "after", "above",
  "below", "to", "from", "up", "down", "in", "out", "on", "off", "over", "under",
  "again", "further", "then", "once", "here", "there", "when", "where", "why",
  "how", "all", "both", "each", "few", "more", "most", "other", "some", "such",
  "no", "nor", "not", "only", "own", "same", "so", "than", "too", "very",
  "can", "will", "just", "should", "now",
]);

function cleanText(text: string): string {
  let t = text.toLowerCase().trim();
  t = t.replace(/http\S+|www\.\S+/g, "");       // remove URLs
  t = t.replace(/<[^>]+>/g, "");                  // remove HTML
  t = t.replace(/[^\w\s]/g, " ");                 // remove punctuation
  t = t.replace(/\d+/g, "");                      // remove numbers
  t = t.replace(/\s+/g, " ").trim();              // collapse whitespace
  return t;
}

function tokenize(text: string): string[] {
  const cleaned = cleanText(text);
  return cleaned.split(" ").filter(t => t.length > 2 && !STOPWORDS.has(t));
}


// Sentiment Analysis

/** Positive education-domain words with sentiment weights */
const POSITIVE_EDU_WORDS: Record<string, number> = {
  excellent: 0.4, amazing: 0.35, outstanding: 0.4, brilliant: 0.35,
  inspiring: 0.35, engaging: 0.3, helpful: 0.25, clear: 0.25,
  wonderful: 0.3, fantastic: 0.3, knowledgeable: 0.25, supportive: 0.25,
  motivating: 0.3, interactive: 0.25, organized: 0.2, prepared: 0.2,
  passionate: 0.3, patient: 0.25, approachable: 0.25, practical: 0.2,
  thorough: 0.2, responsive: 0.2, innovative: 0.2, dedicated: 0.25,
  encourage: 0.2, recommend: 0.2, enjoyable: 0.25, effective: 0.2,
  love: 0.3, best: 0.3, great: 0.25, good: 0.15,
};

/** Negative education-domain words with sentiment weights */
const NEGATIVE_EDU_WORDS: Record<string, number> = {
  boring: -0.35, confusing: -0.3, unclear: -0.3, unhelpful: -0.35,
  disorganized: -0.3, rushed: -0.25, monotone: -0.3, difficult: -0.2,
  frustrating: -0.3, waste: -0.35, poor: -0.3, terrible: -0.4,
  awful: -0.4, worst: -0.4, slow: -0.2, fast: -0.15,
  rude: -0.35, unprepared: -0.3, lazy: -0.35, unfair: -0.3,
  biased: -0.3, irrelevant: -0.25, outdated: -0.25, incompetent: -0.4,
  intimidating: -0.25, unapproachable: -0.3, disappointing: -0.3,
  hate: -0.35, bad: -0.25, horrible: -0.4, never: -0.15,
};

export interface SentimentResult {
  sentiment: "positive" | "negative" | "neutral";
  polarity: number;
  subjectivity: number;
  confidence: number;
  scores: { positive: number; negative: number; neutral: number };
  keywords: Array<{ word: string; impact: string; weight: number }>;
}

export interface BatchSentimentResult {
  results: SentimentResult[];
  aggregate: {
    total: number;
    positive: number;
    negative: number;
    neutral: number;
    positivePercent: number;
    negativePercent: number;
    neutralPercent: number;
    avgPolarity: number;
  };
}

/**
 * Analyze sentiment of a single feedback text using keyword matching
 * with education-domain lexicon and weighted scoring.
 */
export function analyzeSentiment(text: string): SentimentResult {
  if (typeof text !== "string" || !text.trim()) {
    return {
      sentiment: "neutral",
      polarity: 0,
      subjectivity: 0,
      confidence: 0,
      scores: { positive: 0.33, negative: 0.33, neutral: 0.34 },
      keywords: [],
    };
  }

  const lower = text.toLowerCase();
  const tokens = lower.replace(/[^\w\s']/g, " ").split(/\s+/).filter(Boolean);
  const negationWords = new Set(["not", "never", "no", "hardly", "barely", "don't", "doesn't", "didn't", "isn't", "wasn't", "aren't", "weren't", "cannot", "can't"]);
  const hasPrecedingNegation = (word: string) => {
    const idx = tokens.indexOf(word);
    if (idx <= 0) return false;
    return negationWords.has(tokens[idx - 1]) || (idx >= 2 && negationWords.has(tokens[idx - 2]));
  };

  let domainScore = 0;
  const keywords: SentimentResult["keywords"] = [];

  // Match positive words (with negation inversion)
  for (const [word, score] of Object.entries(POSITIVE_EDU_WORDS)) {
    const regex = new RegExp(`\\b${word}\\b`, "i");
    if (regex.test(lower)) {
      const negated = hasPrecedingNegation(word);
      const effectiveScore = negated ? -score * 0.8 : score;
      domainScore += effectiveScore;
      keywords.push({ word: negated ? `not ${word}` : word, impact: negated ? "negative" : "positive", weight: Math.abs(effectiveScore) });
    }
  }

  // Match negative words (with negation dampening)
  for (const [word, score] of Object.entries(NEGATIVE_EDU_WORDS)) {
    const regex = new RegExp(`\\b${word}\\b`, "i");
    if (regex.test(lower)) {
      const negated = hasPrecedingNegation(word);
      const effectiveScore = negated ? Math.abs(score) * 0.4 : score;
      domainScore += effectiveScore;
      keywords.push({ word: negated ? `not ${word}` : word, impact: negated ? "positive" : "negative", weight: Math.abs(effectiveScore) });
    }
  }

  // Clamp polarity to [-1, 1]
  const polarity = Math.max(-1, Math.min(1, domainScore));

  // Estimate subjectivity: more emotional words → higher subjectivity
  const subjectivity = Math.min(1, keywords.length * 0.15);

  // Compute sentiment label and probability scores
  let posScore: number, negScore: number, neuScore: number;
  let sentiment: SentimentResult["sentiment"];

  if (polarity > 0.1) {
    posScore = Math.min(0.95, 0.5 + polarity * 0.45);
    negScore = Math.max(0.02, 0.3 - polarity * 0.25);
    neuScore = 1.0 - posScore - negScore;
    sentiment = "positive";
  } else if (polarity < -0.1) {
    negScore = Math.min(0.95, 0.5 + Math.abs(polarity) * 0.45);
    posScore = Math.max(0.02, 0.3 - Math.abs(polarity) * 0.25);
    neuScore = 1.0 - posScore - negScore;
    sentiment = "negative";
  } else {
    neuScore = 0.5 + (1 - Math.abs(polarity) * 10) * 0.2;
    posScore = (1 - neuScore) / 2 + polarity * 0.1;
    negScore = (1 - neuScore) / 2 - polarity * 0.1;
    sentiment = "neutral";
  }

  // Normalize scores to sum to 1
  const total = posScore + negScore + neuScore;
  posScore /= total;
  negScore /= total;
  neuScore /= total;

  const confidence = Math.max(posScore, negScore, neuScore);

  // Sort keywords by weight descending, take top 8
  keywords.sort((a, b) => b.weight - a.weight);

  return {
    sentiment,
    polarity: parseFloat(polarity.toFixed(4)),
    subjectivity: parseFloat(subjectivity.toFixed(4)),
    confidence: parseFloat(confidence.toFixed(4)),
    scores: {
      positive: parseFloat(posScore.toFixed(4)),
      negative: parseFloat(negScore.toFixed(4)),
      neutral: parseFloat(neuScore.toFixed(4)),
    },
    keywords: keywords.slice(0, 8),
  };
}

/**
 * Batch sentiment analysis with aggregate statistics.
 */
export function batchSentiment(texts: string[]): BatchSentimentResult {
  const safeTexts = Array.isArray(texts) ? texts : [];
  const results = safeTexts.filter(t => typeof t === "string" && t.trim()).map(t => analyzeSentiment(t));

  if (results.length === 0) {
    return {
      results: [],
      aggregate: { total: 0, positive: 0, negative: 0, neutral: 0, positivePercent: 0, negativePercent: 0, neutralPercent: 0, avgPolarity: 0 },
    };
  }

  const posCount = results.filter(r => r.sentiment === "positive").length;
  const negCount = results.filter(r => r.sentiment === "negative").length;
  const neuCount = results.filter(r => r.sentiment === "neutral").length;
  const avgPolarity = results.reduce((sum, r) => sum + r.polarity, 0) / results.length;

  return {
    results,
    aggregate: {
      total: results.length,
      positive: posCount,
      negative: negCount,
      neutral: neuCount,
      positivePercent: parseFloat((posCount / results.length * 100).toFixed(1)),
      negativePercent: parseFloat((negCount / results.length * 100).toFixed(1)),
      neutralPercent: parseFloat((neuCount / results.length * 100).toFixed(1)),
      avgPolarity: parseFloat(avgPolarity.toFixed(4)),
    },
  };
}


// Topic Extraction

/** Education-domain topic clusters with associated keywords */
const TOPIC_CLUSTERS: Record<string, { keywords: string[]; label: string; icon: string }> = {
  pace: {
    keywords: ["fast", "slow", "pace", "speed", "rushed", "quick", "hurry", "hurried",
      "too fast", "too slow", "pacing", "time management"],
    label: "Teaching Pace",
    icon: "⏱️",
  },
  clarity: {
    keywords: ["clear", "unclear", "confusing", "confused", "understand", "explain",
      "explanation", "clarity", "understandable", "hard to follow", "vague",
      "ambiguous", "straightforward"],
    label: "Clarity & Explanation",
    icon: "💡",
  },
  examples: {
    keywords: ["example", "examples", "practical", "practice", "real world", "hands on",
      "demo", "demonstration", "application", "applied", "case study",
      "real life", "scenario"],
    label: "Practical Examples",
    icon: "📝",
  },
  engagement: {
    keywords: ["boring", "engaging", "interesting", "interactive", "participation",
      "involve", "involved", "monotone", "dull", "exciting", "fun",
      "enthusiasm", "passionate", "energy", "dynamic", "lively"],
    label: "Student Engagement",
    icon: "🎯",
  },
  content: {
    keywords: ["content", "material", "syllabus", "curriculum", "topic", "depth",
      "coverage", "relevant", "irrelevant", "outdated", "comprehensive",
      "thorough", "surface level", "detailed"],
    label: "Course Content",
    icon: "📚",
  },
  assessment: {
    keywords: ["exam", "test", "quiz", "assignment", "grading", "marks", "grade",
      "evaluation", "fair", "unfair", "difficult", "easy", "hard",
      "homework", "project", "rubric"],
    label: "Assessment & Grading",
    icon: "📊",
  },
  communication: {
    keywords: ["communicate", "communication", "respond", "response", "email",
      "available", "availability", "approachable", "feedback", "listen",
      "accessible", "office hours", "doubt", "question", "answer"],
    label: "Communication",
    icon: "💬",
  },
  resources: {
    keywords: ["resource", "resources", "material", "slides", "notes", "textbook",
      "reference", "video", "recording", "online", "pdf", "handout",
      "study material"],
    label: "Learning Resources",
    icon: "📖",
  },
  support: {
    keywords: ["help", "support", "guidance", "mentor", "mentoring", "encourage",
      "encouraging", "patient", "caring", "understanding", "helpful",
      "supportive", "motivate", "motivation"],
    label: "Student Support",
    icon: "🤝",
  },
  organization: {
    keywords: ["organized", "disorganized", "structure", "plan", "planning",
      "prepared", "unprepared", "schedule", "systematic", "chaotic",
      "well structured", "structured"],
    label: "Organization & Preparation",
    icon: "📋",
  },
};

export interface TopicMatch {
  topic: string;
  label: string;
  icon: string;
  confidence: number;
  matchedKeywords: string[];
  score: number;
}

export interface TopicResult {
  topics: TopicMatch[];
  tokens: string[];
  topicCount: number;
}

export interface BatchTopicResult {
  frequency: Array<{
    topic: string;
    label: string;
    icon: string;
    count: number;
    percentage: number;
    avgConfidence: number;
  }>;
  weakAreas: string[];
  totalFeedback: number;
  topicsDetected: number;
  perFeedback: TopicResult[];
}

/**
 * Extract education-relevant topics from a single feedback text
 * using keyword-cluster matching with confidence scoring.
 */
export function extractTopics(text: string): TopicResult {
  if (typeof text !== "string" || !text.trim()) {
    return { topics: [], tokens: [], topicCount: 0 };
  }

  const lower = text.toLowerCase();
  const tokens = tokenize(text);
  const matchedTopics: TopicMatch[] = [];

  for (const [topicKey, topicData] of Object.entries(TOPIC_CLUSTERS)) {
    let score = 0;
    const matchedKeywords: string[] = [];

    for (const kw of topicData.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
      const regex = new RegExp(`\\b${escaped}\\b`, "i");
      if (regex.test(lower)) {
        score += kw.includes(" ") ? 2 : 1;
        matchedKeywords.push(kw);
      }
    }

    if (score > 0) {
      matchedTopics.push({
        topic: topicKey,
        label: topicData.label,
        icon: topicData.icon,
        confidence: parseFloat(Math.min(1, score / 3).toFixed(2)),
        matchedKeywords,
        score,
      });
    }
  }

  // Sort by score descending
  matchedTopics.sort((a, b) => b.score - a.score);

  return {
    topics: matchedTopics,
    tokens: tokens.slice(0, 20),
    topicCount: matchedTopics.length,
  };
}

/**
 * Batch topic extraction with frequency statistics.
 */
export function batchTopicExtraction(texts: string[]): BatchTopicResult {
  const safeTexts = Array.isArray(texts) ? texts : [];
  const topicCounts: Record<string, number> = {};
  const topicDetails: Record<string, { label: string; icon: string; totalMentions: number; confidenceSum: number; negMentions: number; polaritySum: number }> = {};
  const perFeedback: TopicResult[] = [];
  let processedCount = 0;

  for (const text of safeTexts) {
    if (typeof text !== "string" || !text.trim()) continue;
    processedCount++;

    const result = extractTopics(text);
    const sentiment = analyzeSentiment(text);
    perFeedback.push(result);

    for (const topic of result.topics) {
      const key = topic.topic;
      topicCounts[key] = (topicCounts[key] || 0) + 1;
      if (!topicDetails[key]) {
        topicDetails[key] = { label: topic.label, icon: topic.icon, totalMentions: 0, confidenceSum: 0, negMentions: 0, polaritySum: 0 };
      }
      topicDetails[key].totalMentions++;
      topicDetails[key].confidenceSum += topic.confidence;
      topicDetails[key].polaritySum += sentiment.polarity;
      if (sentiment.sentiment !== "positive") {
        topicDetails[key].negMentions++;
      }
    }
  }

  // Build frequency chart data, sorted by count descending
  const frequency = Object.entries(topicCounts)
    .map(([topicKey, count]) => {
      const detail = topicDetails[topicKey];
      const avgConf = detail.confidenceSum / detail.totalMentions;
      return {
        topic: topicKey,
        label: detail.label,
        icon: detail.icon,
        count,
        percentage: processedCount ? parseFloat((count / processedCount * 100).toFixed(1)) : 0,
        avgConfidence: parseFloat(avgConf.toFixed(2)),
      };
    })
    .sort((a, b) => b.count - a.count);

  const negativeTopics = frequency
    .filter((f) => {
      const d = topicDetails[f.topic];
      return d && (d.negMentions > 0 || d.polaritySum / d.totalMentions < 0.15);
    })
    .map((f) => f.label);

  const weakAreas = (negativeTopics.length > 0 ? negativeTopics : frequency.map((f) => f.label)).slice(0, 5);

  return {
    frequency,
    weakAreas,
    totalFeedback: processedCount,
    topicsDetected: frequency.length,
    perFeedback: perFeedback.slice(0, 50),
  };
}


// Suggestion Generation

/** Suggestion templates mapped to detected topics */
const SUGGESTION_TEMPLATES: Record<string, Array<{ suggestion: string; priority: "high" | "medium" | "low"; category: string }>> = {
  pace: [
    { suggestion: "Consider varying your lecture pace — slow down for complex topics and speed up for review", priority: "high", category: "teaching-style" },
    { suggestion: "Add periodic 'checkpoint' moments where students can indicate if they need more time", priority: "medium", category: "teaching-style" },
    { suggestion: "Provide recorded lectures so students can review at their own pace", priority: "medium", category: "resources" },
  ],
  clarity: [
    { suggestion: "Use more visual aids (diagrams, flowcharts) to explain complex concepts", priority: "high", category: "content" },
    { suggestion: "Start each topic with a real-world analogy before diving into theory", priority: "high", category: "teaching-style" },
    { suggestion: "Summarize key takeaways at the end of each lecture section", priority: "medium", category: "teaching-style" },
  ],
  examples: [
    { suggestion: "Include more hands-on coding examples and live demonstrations", priority: "high", category: "content" },
    { suggestion: "Add case studies from industry to show real-world applications", priority: "high", category: "content" },
    { suggestion: "Create practice problem sets that mirror exam-style questions", priority: "medium", category: "assessment" },
  ],
  engagement: [
    { suggestion: "Introduce interactive polls or quizzes during lectures", priority: "high", category: "engagement" },
    { suggestion: "Use think-pair-share activities to boost participation", priority: "medium", category: "engagement" },
    { suggestion: "Start lectures with an interesting hook or current event related to the topic", priority: "medium", category: "teaching-style" },
  ],
  content: [
    { suggestion: "Update course material with the latest industry trends and technologies", priority: "high", category: "content" },
    { suggestion: "Align content more closely with the learning objectives", priority: "medium", category: "content" },
    { suggestion: "Add supplementary reading lists for students who want to go deeper", priority: "low", category: "resources" },
  ],
  assessment: [
    { suggestion: "Provide clearer rubrics so students know exactly how they'll be evaluated", priority: "high", category: "assessment" },
    { suggestion: "Include more formative assessments (mini-quizzes, reflections) throughout the course", priority: "medium", category: "assessment" },
    { suggestion: "Offer practice exams or sample questions before major assessments", priority: "medium", category: "assessment" },
  ],
  communication: [
    { suggestion: "Set up regular office hours and respond to student queries within 24 hours", priority: "high", category: "communication" },
    { suggestion: "Create an FAQ document addressing common student questions", priority: "medium", category: "resources" },
    { suggestion: "Use a discussion forum or chat channel for quick student-teacher communication", priority: "medium", category: "communication" },
  ],
  resources: [
    { suggestion: "Share lecture slides and notes before each class", priority: "high", category: "resources" },
    { suggestion: "Curate a list of free online resources (videos, articles) for each topic", priority: "medium", category: "resources" },
    { suggestion: "Create short summary videos for key concepts", priority: "low", category: "resources" },
  ],
  support: [
    { suggestion: "Identify struggling students early and offer targeted help sessions", priority: "high", category: "support" },
    { suggestion: "Create peer tutoring or study group programs", priority: "medium", category: "support" },
    { suggestion: "Provide positive reinforcement and constructive feedback on assignments", priority: "medium", category: "support" },
  ],
  organization: [
    { suggestion: "Share a detailed course outline with clear milestones at the start", priority: "high", category: "organization" },
    { suggestion: "Use a consistent lecture structure so students know what to expect", priority: "medium", category: "organization" },
    { suggestion: "Send weekly summary emails outlining upcoming topics and deadlines", priority: "low", category: "organization" },
  ],
};

export interface SuggestionItem {
  suggestion: string;
  priority: "high" | "medium" | "low";
  category: string;
  basedOnTopic: string;
  topicMentions: number;
  topicIcon: string;
}

export interface SuggestionResult {
  suggestions: SuggestionItem[];
  sentimentOverview: BatchSentimentResult["aggregate"];
  topicAnalysis: BatchTopicResult["frequency"];
  summary: string;
  teacherName: string;
  subject: string;
}

/**
 * Generate actionable improvement suggestions for a teacher
 * based on sentiment and topic analysis of their feedback.
 */
export function generateSuggestions(
  feedbackTexts: string[],
  teacherName: string = "Teacher",
  subject: string = "General"
): SuggestionResult {
  const cleanTexts = (Array.isArray(feedbackTexts) ? feedbackTexts : []).filter(
    (t) => typeof t === "string" && t.trim().length > 0
  );
  if (cleanTexts.length === 0) {
    return {
      suggestions: [],
      sentimentOverview: { total: 0, positive: 0, negative: 0, neutral: 0, positivePercent: 0, negativePercent: 0, neutralPercent: 0, avgPolarity: 0 },
      topicAnalysis: [],
      summary: `No feedback available for ${teacherName} yet.`,
      teacherName,
      subject,
    };
  }

  // Run analyses
  const sentimentData = batchSentiment(cleanTexts);
  const topicData = batchTopicExtraction(cleanTexts);

  // Prioritize topics tied to weak/constructive feedback rather than purely positive comments
  const weakSet = new Set(topicData.weakAreas);
  const candidateTopics = topicData.frequency.filter((tf) => weakSet.has(tf.label));
  const topicsForSuggestions = candidateTopics.length > 0 ? candidateTopics : topicData.frequency;

  const suggestions: SuggestionItem[] = [];
  const seen = new Set<string>();

  for (const topicFreq of topicsForSuggestions) {
    const templates = SUGGESTION_TEMPLATES[topicFreq.topic];
    if (!templates) continue;

    for (const template of templates) {
      if (!seen.has(template.suggestion)) {
        seen.add(template.suggestion);
        suggestions.push({
          suggestion: template.suggestion,
          priority: template.priority,
          category: template.category,
          basedOnTopic: topicFreq.label,
          topicMentions: topicFreq.count,
          topicIcon: topicFreq.icon,
        });
      }
    }
  }

  const agg = sentimentData.aggregate;
  if (agg.negativePercent > 50) {
    suggestions.unshift({
      suggestion: `Critical: ${agg.negativePercent}% of feedback is negative. Consider a comprehensive teaching approach review.`,
      priority: "high",
      category: "overall",
      basedOnTopic: "Sentiment Analysis",
      topicMentions: agg.negative,
      topicIcon: "⚠️",
    });
  }
  if (agg.positivePercent > 70) {
    suggestions.push({
      suggestion: `Great work! ${agg.positivePercent}% of feedback is positive. Keep up the excellent teaching!`,
      priority: "low",
      category: "overall",
      basedOnTopic: "Sentiment Analysis",
      topicMentions: agg.positive,
      topicIcon: "🌟",
    });
  }

  const priorityOrder: Record<string, number> = { high: 0, medium: 1, low: 2 };
  suggestions.sort((a, b) => (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1));

  const topTopics = topicData.frequency.slice(0, 3).map((t) => t.label);
  const summaryParts = [`Analysis of ${cleanTexts.length} feedback entries for ${teacherName} (${subject}).`];
  if (topTopics.length > 0) {
    summaryParts.push(`Most discussed areas: ${topTopics.join(", ")}.`);
  }
  if (agg.negativePercent > 30) {
    summaryParts.push(`⚠️ ${agg.negativePercent}% negative sentiment detected — attention needed.`);
  } else if (agg.positivePercent > 60) {
    summaryParts.push(`✅ ${agg.positivePercent}% positive sentiment — strong performance.`);
  }

  return {
    suggestions: suggestions.slice(0, 15),
    sentimentOverview: agg,
    topicAnalysis: topicData.frequency,
    summary: summaryParts.join(" "),
    teacherName,
    subject,
  };
}

/**
 * Polishes short or unconstructive feedback comments into more professional,
 * constructive student feedback templates using matching logic.
 */
export function polishFeedback(comment: string): string {
  const trimmed = comment.trim();
  if (!trimmed) return comment;

  const lower = trimmed.toLowerCase();

  // 1. Direct match for short common phrases
  const shortPhrases: Record<string, string> = {
    "good class": "The lectures are well-organized, engaging, and provide clear explanations of the subject matter.",
    "great teacher": "The instructor is highly supportive, knowledgeable, and always approachable during query sessions.",
    "boring lectures": "The classes would be more engaging if they included more interactive sessions or practical examples.",
    "too fast": "The pacing of the lectures is a bit fast, and it would be helpful if we could slow down for complex topics.",
    "too slow": "The lecture speed is relatively slow; introducing more interactive activities or discussions would boost engagement.",
    "hard to understand": "Some concepts are difficult to grasp; presenting more practical real-world examples would improve clarity.",
    "unclear explanation": "The explanations are sometimes difficult to follow. Providing detailed visual aids or slide summaries would be beneficial.",
    "unfair grading": "The assessment rubrics could be clearer so students know exactly how they are being evaluated.",
    "no slides": "Sharing lecture slides and reading reference materials before each class would greatly support our study."
  };

  for (const [key, replacement] of Object.entries(shortPhrases)) {
    if (lower === key || lower === key + "." || lower === key + "!") {
      return replacement;
    }
  }

  // 2. Map specific improvement needs only when constructive/negative intent is detected
  const sentimentInfo = analyzeSentiment(trimmed);
  const critiqueMarkers = [
    "too fast", "too slow", "rushed", "boring", "monotone", "unclear", "confusing", "confused",
    "hard to", "difficult", "need more", "needs more", "more examples", "no slides", "no notes",
    "missing", "lack", "could be", "should be", "improve", "better"
  ];
  const hasCritiqueIntent =
    sentimentInfo.sentiment === "negative" ||
    critiqueMarkers.some((marker) => lower.includes(marker));

  const mapping = [
    { keys: ["fast", "speed", "rushed", "too slow"], improvement: "adjusting the pacing to allow more time for questions" },
    { keys: ["unclear", "confusing", "confused", "hard to follow", "hard to understand"], improvement: "providing clearer explanations of complex concepts" },
    { keys: ["example", "practical", "real world", "demo"], improvement: "incorporating more practical real-world examples and live demos" },
    { keys: ["boring", "monotone", "dull"], improvement: "increasing class engagement through interactive polls or group discussions" },
    { keys: ["slide", "note", "resource", "material", "no slides"], improvement: "sharing slides and reference notes prior to the lectures" }
  ];

  if (hasCritiqueIntent) {
    const matchedImprovements: string[] = [];
    for (const item of mapping) {
      if (item.keys.some((k) => lower.includes(k))) {
        matchedImprovements.push(item.improvement);
      }
    }

    if (matchedImprovements.length > 0) {
      return `While the course content is comprehensive, I believe the class experience could be enhanced by ${matchedImprovements.join(" and ")}.`;
    }
  }

  // 3. For already long / verbose feedback, do simple polishing (capitalization, cleanup of informal text, replacement of abusive/harsh terms)
  let polished = trimmed;

  const replacements: Record<string, string> = {
    "grt": "great",
    "prof": "professor",
    "ppt": "lecture slides",
    "hw": "assignments",
    "terrible": "unsatisfactory",
    "bad": "unsatisfactory",
    "stupid": "unclear",
    "boring": "less interactive",
    "hate": "would prefer improvements in",
    "lazy": "unprepared",
    "worst": "least effective"
  };

  for (const [slang, formal] of Object.entries(replacements)) {
    const regex = new RegExp(`\\b${slang}\\b`, "gi");
    polished = polished.replace(regex, formal);
  }

  polished = polished.charAt(0).toUpperCase() + polished.slice(1);
  if (!polished.endsWith(".") && !polished.endsWith("!") && !polished.endsWith("?")) {
    polished += ".";
  }

  return polished;
}

export function isDoubtOrQuestion(text: string): boolean {
  const clean = text.toLowerCase().trim();
  
  // Rule 1: Question mark
  if (clean.includes("?")) {
    return true;
  }
  
  // Rule 2: Standard question prefixes
  const questionWords = [
    "how", "what", "why", "explain", "describe", "define", 
    "where", "when", "who", "which", "can", "could", 
    "is", "are", "do", "does", "help", "solve", "question", "doubt",
    "please clarify", "clarify", "give me", "show me"
  ];
  
  const words = clean.split(/\s+/);
  if (words.length > 0 && questionWords.includes(words[0])) {
    return true;
  }
  
  // Rule 3: Contains common doubt phrases
  const doubtPhrases = [
    "how to", "what is", "why does", "difference between", 
    "can you", "could you", "help me with", "stuck on", "i don't understand",
    "i do not understand", "confused about", "meaning of"
  ];
  
  if (doubtPhrases.some(phrase => clean.includes(phrase))) {
    return true;
  }

  // Rule 4: Learning/academic topic context with common action words
  const learningKeywords = ["note", "study", "formula", "concept", "algorithm", "python", "code", "syntax", "exam", "test", "quiz", "midterm", "assignment", "homework", "project", "analytics", "data", "machine learning", "regression", "lecture"];
  const hasLearningKeyword = learningKeywords.some(kw => clean.includes(kw));
  if (hasLearningKeyword && words.length <= 15) {
    if (words.some(w => ["how", "what", "why", "explain", "help", "clarify", "difference", "stuck", "confused", "meaning"].includes(w))) {
      return true;
    }
  }

  return false;
}

export function generateDoubtReplies(doubtText: string): string[] {
  const clean = (typeof doubtText === "string" ? doubtText : "").toLowerCase().trim();
  const hasWord = (w: string) => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(clean);
  const templates: string[] = [];

  // Match notes / study queries (course-agnostic)
  if (hasWord("note") || hasWord("notes") || hasWord("study") || hasWord("prepare")) {
    templates.push(
      "Thank you for the question. Focus on summarizing the core definitions, key theorems or workflows, and worked examples from each lecture module.",
      "I recommend organizing your study notes by weekly syllabus topic and reviewing the course materials uploaded in the Study Assistant section.",
      "Building concise concept summaries alongside solved practice problems is one of the most effective ways to prepare for class discussions."
    );
  }
  // Match python / code / programming / bug / error
  if (templates.length < 3 && (hasWord("python") || hasWord("code") || hasWord("programming") || hasWord("syntax") || hasWord("error") || hasWord("bug"))) {
    templates.push(
      "For programming or syntax issues, inspect the full stack trace and isolate the failing step with a minimal reproducible input.",
      "Please review the reference examples shared in the course documents. If the runtime or compiler error persists, bring your snippet to office hours.",
      "Verify your runtime environment and package versions first, then walk through the logic line-by-line or test edge inputs."
    );
  }
  // Match exam / test / quiz / midterm / grades
  if (templates.length < 3 && (hasWord("exam") || hasWord("test") || hasWord("quiz") || hasWord("midterm") || hasWord("grade"))) {
    templates.push(
      "To prepare for the upcoming assessment, prioritize active practice quizzes, assignment solutions, and core concepts covered up to this week.",
      "Focus on understanding why an approach works rather than rote memorization, and review the feedback from prior formative quizzes.",
      "I recommend reviewing the published lecture summaries and bringing any remaining conceptual questions before the review session."
    );
  }
  // Match project / assignment / homework / lab / task
  if (templates.length < 3 && (hasWord("project") || hasWord("assignment") || hasWord("homework") || hasWord("task") || hasWord("lab"))) {
    templates.push(
      "For the assignment, carefully check every rubric requirement and explain the reasoning behind your methodology and results.",
      "If you hit a blocker, isolate which input or requirement triggers the issue and share what you have tried during office hours.",
      "Be sure to validate boundary and empty-input cases before finalizing your submission."
    );
  }
  // Match data / analytics / statistics / dataset
  if (templates.length < 3 && (hasWord("data") || hasWord("analytics") || hasWord("statistics") || hasWord("dataset"))) {
    templates.push(
      "When working on analytical tasks, start by validating missing values, checking distributions, and verifying assumptions before choosing a model.",
      "Review the exploratory workflow guides in Course Documents and compare baseline metrics against your final model output.",
      "Focus on interpreting what the numerical results imply in context rather than reporting raw metrics alone."
    );
  }

  // Fallback / default academic templates if no specific topic matches
  if (templates.length < 3) {
    const fallbacks = [
      "That is a great question. I recommend reviewing the relevant lecture slides and the recommended textbook chapters. We can go over this concept in detail during the next session.",
      "To understand this topic better, try practicing the related exercises in the worksheets. Let me know if you'd like to schedule a quick call to discuss.",
      "I will address this doubt during our next live lecture to ensure everyone is on the same page. In the meantime, try looking at the resources under the Course Documents section."
    ];
    
    for (const fb of fallbacks) {
      if (!templates.includes(fb) && templates.length < 3) {
        templates.push(fb);
      }
    }
  }

  return templates.slice(0, 3);
}

export function generateQuizFromText(title: string, content: string) {
  const lower = (title + " " + content).toLowerCase();
  
  const webQuestions = [
    {
      question: "Which of the following is true regarding the event loop in JavaScript?",
      options: [
        "Macro-tasks are executed before micro-tasks inside the event loop cycle.",
        "Micro-task queue has higher priority, running immediately after the current call stack clears.",
        "Web APIs execute code directly on the main JavaScript engine thread.",
        "SetTimeout callbacks are placed in the micro-task queue."
      ],
      correctAnswer: 1,
      points: 10
    },
    {
      question: "What does the SameSite=Lax cookie attribute specify?",
      options: [
        "Cookies are never sent on cross-site requests.",
        "Cookies are sent on all cross-site subresource requests like images.",
        "Cookies are withheld on cross-site subresource requests but sent during top-level cross-site navigations.",
        "Cookies are only sent on secure HTTPS connections."
      ],
      correctAnswer: 2,
      points: 10
    },
    {
      question: "What is the primary role of a Service Worker in a Progressive Web App (PWA)?",
      options: [
        "To synchronize database transactions locally.",
        "To intercept network requests, serve cached resources offline, and run background synchronization.",
        "To compile JSX code into JavaScript on the client side.",
        "To establish high-speed WebRTC peer-to-peer data channels."
      ],
      correctAnswer: 1,
      points: 10
    }
  ];

  const dbmsQuestions = [
    {
      question: "Which normal form guarantees the elimination of all multi-valued dependencies?",
      options: ["Second Normal Form (2NF)", "Third Normal Form (3NF)", "Boyce-Codd Normal Form (BCNF)", "Fourth Normal Form (4NF)"],
      correctAnswer: 3,
      points: 10
    },
    {
      question: "What is the primary function of a write-ahead log (WAL) in database recovery?",
      options: [
        "To log user access logs for security audits.",
        "To ensure transaction updates are committed to the transaction log before database pages are written to disk.",
        "To index foreign key relationships for speed.",
        "To keep a copy of deleted records for rollback transactions."
      ],
      correctAnswer: 1,
      points: 10
    },
    {
      question: "In transaction isolation levels, what is a phantom read?",
      options: [
        "A transaction re-reads a row and finds different column values modified by a committed transaction.",
        "A transaction reads uncommitted changes from another transaction.",
        "A transaction queries a set of rows matching a condition, and a second transaction inserts/deletes rows matching it before commit.",
        "A transaction reads data that was cached locally on another node."
      ],
      correctAnswer: 2,
      points: 10
    }
  ];

  const dsQuestions = [
    {
      question: "In Machine Learning, what does the bias-variance tradeoff specify?",
      options: [
        "High bias models suffer from overfitting; High variance models underfit.",
        "High bias models represent underfitting; High variance models represent overfitting.",
        "Bias and variance can both be minimized to zero simultaneously.",
        "Variance refers to the systematic error of the predictor."
      ],
      correctAnswer: 1,
      points: 10
    },
    {
      question: "Which evaluation metric is most appropriate for a highly imbalanced classification dataset?",
      options: ["Accuracy", "Mean Absolute Error", "F1-Score / Precision-Recall AUC", "R-Squared"],
      correctAnswer: 2,
      points: 10
    },
    {
      question: "What is the primary objective of Principal Component Analysis (PCA)?",
      options: [
        "To split dataset into test and training subsets.",
        "To reduce dimensionality while preserving as much variance as possible.",
        "To group records into K distinct clusters.",
        "To optimize neural network weight updates."
      ],
      correctAnswer: 1,
      points: 10
    }
  ];

  const genericQuestions = [
    {
      question: "Based on the material, what is the primary focus of this study unit?",
      options: [
        "To understand the fundamental definitions and terminology introduced in the document.",
        "To review historical events unrelated to the current subject curriculum.",
        "To prepare for advanced graduate-level lab research procedures.",
        "To perform hardware installations of secondary servers."
      ],
      correctAnswer: 0,
      points: 10
    },
    {
      question: "According to the document text, which statement is true about the core concepts discussed?",
      options: [
        "They are completely theoretical and cannot be applied in practical projects.",
        "They form the structural foundation of the subject and should be studied thoroughly.",
        "They are deprecated guidelines that are no longer followed in the industry.",
        "They require high-performance hardware configurations to be implemented."
      ],
      correctAnswer: 1,
      points: 10
    }
  ];

  if (lower.includes("web") || lower.includes("html") || lower.includes("css") || lower.includes("javascript") || lower.includes("js")) {
    return webQuestions;
  }
  if (lower.includes("dbms") || lower.includes("sql") || lower.includes("database") || lower.includes("query") || lower.includes("nosql")) {
    return dbmsQuestions;
  }
  if (lower.includes("machine learning") || lower.includes("data science") || lower.includes("regression") || lower.includes("classification") || lower.includes("model")) {
    return dsQuestions;
  }

  // Try to generate 1 specific question dynamically by extracting a sentence from the text if possible!
  const sentences = content.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 30 && s.length < 120);
  if (sentences.length > 0) {
    const chosenSentence = sentences[Math.floor(Math.random() * sentences.length)];
    const words = chosenSentence
      .split(/\s+/)
      .map(w => w.replace(/[^\w]/g, ""))
      .filter(w => w.length > 5);
    if (words.length > 0) {
      const keyword = words[Math.floor(Math.random() * words.length)];
      const escapedKw = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const blankedSentence = chosenSentence.replace(new RegExp(`\\b${escapedKw}\\b`, "i"), "_______");
      
      const dynamicQuestion = {
        question: `Fill in the blank from the reading: "${blankedSentence}"`,
        options: [
          "an unrelated term",
          keyword,
          "a secondary concept",
          "none of the choices"
        ],
        correctAnswer: 1,
        points: 10
      };
      return [dynamicQuestion, ...genericQuestions];
    }
  }

  return genericQuestions;
}


