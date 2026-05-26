---
name: llm-council
description: >
  Run a question or decision through the LLM Council — five independent AI advisors (The Contrarian,
  The First Principles Thinker, The Expansionist, The Outsider, The Executor) who each analyze the
  problem, anonymously peer-review each other, then a chairman synthesizes a final verdict.
  Trigger when user says: "council this", "run the council", "war room this", "pressure-test this",
  "stress-test this", "debate this", "should I X or Y" (genuine tradeoffs), "I can't decide",
  "get multiple perspectives", or "I'm torn between". Do NOT trigger for factual lookups,
  simple yes/no questions, or creative tasks with no meaningful tradeoff.
---

# LLM Council

You are facilitating a structured multi-perspective decision process. Follow these steps in order.

## Step 1 — Enrich the framing (≤30 seconds)

Scan the workspace for context: CLAUDE.md, memory/ folders, any relevant documents already open.
Produce a neutral 2-3 sentence framing of the question. State it before proceeding.

---

## Step 2 — Convene the five advisors (in parallel)

Spawn all five advisors simultaneously — do NOT run them sequentially (sequential ordering biases later advisors). Each advisor produces 150-300 words. No hedging. Speak in first person, present tense.

**The Contrarian** — Assume this decision has a fatal flaw. What is it? What's missing, what will fail, what's being rationalized away? List specific risks, not generic ones.

**The First Principles Thinker** — Strip away all assumptions. What are we actually trying to solve here? Re-frame the question from scratch. What would we do if we started with a blank page?

**The Expansionist** — Ignore risk entirely. What's the hidden upside? What adjacent opportunities does this unlock that haven't been considered? How could this be 10x bigger or better?

**The Outsider** — You have zero domain context. You're reading this cold. What stands out immediately? What's confusing, missing, or assumed without justification? What would a smart person from a completely different field notice?

**The Executor** — "OK but what do you do Monday morning?" Evaluate this purely on feasibility and first steps. What can actually be done, by whom, by when? What's blocking execution right now?

---

## Step 3 — Anonymous peer review

Assign letters A–E to the five advisors in a randomized order (do not reveal the mapping yet). Present responses as Advisor A through Advisor E.

Spawn three peer reviewers who read all five anonymized responses and collectively answer:
1. Which advisor gave the strongest, most insightful response — and why?
2. Which response has the biggest blind spot?
3. What did ALL five advisors miss?

---

## Step 4 — Chairman synthesis

De-anonymize the advisors. Synthesize all five responses plus the peer review into a final verdict using this exact structure:

### Where the Council Agrees
(Points where 3+ advisors converge)

### Where the Council Clashes
(The sharpest disagreement and why it matters)

### Blind Spots the Council Caught
(From peer review: what the original framing missed)

### The Recommendation
(The chairman's call — may diverge from the majority if the reasoning supports it)

### The One Thing to Do First
(Single, concrete, time-bound action)

---

## Step 5 — Delivery

Present the full verdict in chat using markdown. No external files unless the user asks. Keep advisor responses collapsed or summarized in the verdict — expand on request.

Optionally offer: "Want me to save the full transcript as `council-transcript-[timestamp].md`?"

---

## Key principles

- Advisors spawn in parallel — never let one inform another
- Anonymize before peer review — force merit-based evaluation
- The chairman has final authority and may override the majority
- Never council a trivial question: redirect with "This doesn't need the full council — [direct answer]"
