import assert from "node:assert/strict";
import { test } from "node:test";

import {
  appendSignature,
  mergeStreamChunk,
  removeSavedSignature,
  sanitizeModelOutput,
  stripGeneratedClosing,
  truncate,
  truncateTail,
} from "../prompt-engine.js";
import {
  DEFAULT_CONTEXT_MODE,
  getContextModeHint,
  getReplyContext,
  normalizeContextMode,
} from "../context-scope.js";

test("truncate keeps the beginning of the text", () => {
  assert.equal(truncate("hello world", 5), "hello");
  assert.equal(truncate("short", 50), "short");
  assert.equal(truncate("  padded  ", 50), "padded");
  assert.equal(truncate(null, 10), "");
});

test("truncateTail keeps the end of the text", () => {
  assert.equal(truncateTail("hello world", 5), "world");
  assert.equal(truncateTail("short", 50), "short");
  assert.equal(truncateTail(undefined, 10), "");
});

test("sanitizeModelOutput strips code fences, subject lines, and placeholders", () => {
  assert.equal(sanitizeModelOutput("```\nHi there\n```"), "Hi there");
  assert.equal(sanitizeModelOutput("```markdown\nHi there\n```"), "Hi there");
  assert.equal(sanitizeModelOutput("Subject: Re: Lunch\n\nHi there"), "Hi there");
  assert.equal(sanitizeModelOutput("Hi there\n[Your Name]"), "Hi there");
  assert.equal(sanitizeModelOutput("Hi there\n[Saved Signature]"), "Hi there");
});

test("sanitizeModelOutput leaves clean bodies untouched", () => {
  assert.equal(sanitizeModelOutput("Thanks for the update.\nTalk soon."), "Thanks for the update.\nTalk soon.");
});

test("stripGeneratedClosing removes a trailing sign-off phrase", () => {
  assert.equal(stripGeneratedClosing("Thanks for reaching out.\n\nBest regards,"), "Thanks for reaching out.");
  assert.equal(stripGeneratedClosing("See you then.\n\nCheers"), "See you then.");
});

test("stripGeneratedClosing ignores closings buried deep in the body", () => {
  const body = "Thanks!\n\nline\nline\nline\nline\nline\nFinal sentence.";
  assert.equal(stripGeneratedClosing(body), body);
});

test("appendSignature adds the signature once and strips the generated closing", () => {
  const draft = "Sounds good.\n\nBest regards,";
  assert.equal(appendSignature(draft, "Jane Doe"), "Sounds good.\n\nJane Doe");
});

test("appendSignature does not duplicate an existing signature", () => {
  const draft = "Sounds good.\n\nJane Doe";
  assert.equal(appendSignature(draft, "Jane Doe"), "Sounds good.\n\nJane Doe");
});

test("appendSignature without a signature just sanitizes", () => {
  assert.equal(appendSignature("```\nHello\n```", ""), "Hello");
});

test("removeSavedSignature strips a trailing signature only", () => {
  assert.equal(removeSavedSignature("Hi there\n\nJane Doe", "Jane Doe"), "Hi there");
  assert.equal(removeSavedSignature("Jane Doe in the middle here", "Jane Doe"), "Jane Doe in the middle here");
  assert.equal(removeSavedSignature("Hi there", ""), "Hi there");
});

test("mergeStreamChunk handles cumulative streaming", () => {
  let out = "";
  out = mergeStreamChunk(out, "Hello");
  out = mergeStreamChunk(out, "Hello world");
  out = mergeStreamChunk(out, "Hello world!");
  assert.equal(out, "Hello world!");
});

test("mergeStreamChunk handles delta streaming", () => {
  let out = "";
  out = mergeStreamChunk(out, "Hello");
  out = mergeStreamChunk(out, " world");
  out = mergeStreamChunk(out, "!");
  assert.equal(out, "Hello world!");
});

test("mergeStreamChunk ignores empty chunks", () => {
  assert.equal(mergeStreamChunk("Hello", ""), "Hello");
  assert.equal(mergeStreamChunk("Hello", null), "Hello");
});

test("normalizeContextMode falls back to the default", () => {
  assert.equal(normalizeContextMode("conversation"), "conversation");
  assert.equal(normalizeContextMode("selected"), DEFAULT_CONTEXT_MODE);
  assert.equal(normalizeContextMode("garbage"), DEFAULT_CONTEXT_MODE);
  assert.equal(normalizeContextMode(undefined), DEFAULT_CONTEXT_MODE);
});

test("getReplyContext selects the right body per mode", () => {
  const context = {
    selectedBody: "just this one",
    conversationBody: "the whole thread",
    threadKey: "k",
  };
  assert.equal(getReplyContext(context, "selected").body, "just this one");
  assert.equal(getReplyContext(context, "conversation").body, "the whole thread");
  assert.equal(getReplyContext(context, "garbage").body, "just this one");
  assert.equal(getReplyContext(context, "conversation").contextMode, "conversation");
});

test("getReplyContext falls back to body when scoped fields are missing", () => {
  const context = { body: "fallback", threadKey: "k" };
  assert.equal(getReplyContext(context, "selected").body, "fallback");
  assert.equal(getReplyContext(context, "conversation").body, "fallback");
});

test("getContextModeHint describes the selected-email scope", () => {
  const context = { selectedMessageNumber: 2, messageCount: 5 };
  assert.equal(getContextModeHint(context, "selected"), "Replying only to email 2 of 5.");
});

test("getContextModeHint describes a full-thread conversation scope", () => {
  const context = {
    selectedMessageNumber: 3,
    messageCount: 3,
    conversationEmailNumbers: [1, 2, 3],
  };
  assert.equal(getContextModeHint(context, "conversation"), "Using all 3 opened emails.");
});

test("getContextModeHint describes a windowed conversation scope", () => {
  const context = {
    selectedMessageNumber: 7,
    messageCount: 10,
    conversationEmailNumbers: [4, 5, 6, 7, 8],
  };
  assert.equal(getContextModeHint(context, "conversation"), "Using opened emails 4–8 (five closest to your selection).");
});
