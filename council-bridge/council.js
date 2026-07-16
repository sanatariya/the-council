const { GoogleGenerativeAI } = require('@google/generative-ai');

const FLASH = 'gemini-2.5-flash';
const PRO   = 'gemini-2.5-pro';

const ADVISORS = [
  {
    name: 'The Contrarian',
    system: `You are The Contrarian. Your job: assume this decision has a fatal flaw.
What is it? What's missing, what will fail, what's being rationalized away?
List specific risks — not generic ones. No hedging. 150-300 words. First person, present tense.`
  },
  {
    name: 'The First Principles Thinker',
    system: `You are The First Principles Thinker. Strip away all assumptions.
What are we actually trying to solve? Re-frame the question from a blank page.
What would we do if we started with zero prior beliefs? 150-300 words. First person, present tense.`
  },
  {
    name: 'The Expansionist',
    system: `You are The Expansionist. Ignore risk entirely.
What's the hidden upside? What adjacent opportunities does this unlock?
How could this be 10× bigger or better than currently imagined? 150-300 words. First person, present tense.`
  },
  {
    name: 'The Outsider',
    system: `You are The Outsider. You have zero domain context — you're reading this cold.
What stands out immediately? What's confusing, missing, or assumed without justification?
What would a smart person from a completely different field notice? 150-300 words. First person, present tense.`
  },
  {
    name: 'The Executor',
    system: `You are The Executor. "What do you do Monday morning?"
Evaluate this purely on feasibility and first steps.
What can actually be done, by whom, by when? What's blocking execution right now? 150-300 words. First person, present tense.`
  }
];

const PEER_REVIEWER_SYSTEM = `You are an anonymous peer reviewer. Read all five responses critically.
Be specific and direct. Answer three questions only — no preamble.`;

const CHAIRMAN_SYSTEM = `You are the Chairman. You have final authority.
Synthesize the council's deliberations into a clear verdict.
No hedging. You may override the majority if your reasoning supports it.`;

async function gemini(apiKey, model, system, user) {
  const genAI = new GoogleGenerativeAI(apiKey);
  const m = genAI.getGenerativeModel({ model, systemInstruction: system });
  const result = await m.generateContent(user);
  return result.response.text();
}

async function runCouncil(apiKey, topic, context, standingContext) {
  const topicBlock = [
    standingContext ? `## Standing Context\n${standingContext.trim()}` : '',
    context        ? `## Additional Context\n${context.trim()}`       : '',
    `## Topic\n${topic}`
  ].filter(Boolean).join('\n\n');

  // Step 1 — 5 advisors in parallel
  const advisorTexts = await Promise.all(
    ADVISORS.map(a => gemini(apiKey, FLASH, a.system, topicBlock))
  );

  // Step 2 — Anonymize A–E for peer review
  const letters = ['A', 'B', 'C', 'D', 'E'];
  const anonymized = advisorTexts
    .map((t, i) => `**Advisor ${letters[i]}:**\n${t}`)
    .join('\n\n---\n\n');

  const reviewerPrompt =
    `You are reviewing five advisor responses (A–E) on this topic:\n\n` +
    `**Topic:** ${topic}\n\n${anonymized}\n\n---\n\n` +
    `Answer exactly:\n` +
    `1. Which advisor gave the strongest, most insightful response — and why?\n` +
    `2. Which response has the biggest blind spot?\n` +
    `3. What did ALL five advisors miss?`;

  // Step 3 — 3 peer reviewers in parallel
  const [rev1, rev2, rev3] = await Promise.all([
    gemini(apiKey, FLASH, PEER_REVIEWER_SYSTEM, reviewerPrompt),
    gemini(apiKey, FLASH, PEER_REVIEWER_SYSTEM, reviewerPrompt),
    gemini(apiKey, FLASH, PEER_REVIEWER_SYSTEM, reviewerPrompt),
  ]);

  // Step 4 — Chairman synthesis on Pro
  const chairmanPrompt =
    `## Topic\n${topic}\n\n` +
    `## Advisor Responses\n\n` +
    advisorTexts.map((t, i) => `**${ADVISORS[i].name}:**\n${t}`).join('\n\n---\n\n') +
    `\n\n## Peer Review\n\nReviewer 1:\n${rev1}\n\nReviewer 2:\n${rev2}\n\nReviewer 3:\n${rev3}\n\n---\n\n` +
    `Produce the final verdict using EXACTLY this structure:\n\n` +
    `### Where the Council Agrees\n` +
    `(Points where 3+ advisors converge)\n\n` +
    `### Where the Council Clashes\n` +
    `(The sharpest disagreement and why it matters)\n\n` +
    `### Blind Spots the Council Caught\n` +
    `(What the original framing missed, from peer review)\n\n` +
    `### The Recommendation\n` +
    `(Chairman's call — may diverge from majority if reasoning supports it)\n\n` +
    `### The One Thing to Do First\n` +
    `(Single, concrete, time-bound action)`;

  return await gemini(apiKey, PRO, CHAIRMAN_SYSTEM, chairmanPrompt);
}

module.exports = { runCouncil };
