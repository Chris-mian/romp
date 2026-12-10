// The + picker's ⚖ Debate button (the user 2026-12-10, who wanted a guided plan debate without typing a
// command): it starts a Claude Code session under a minted name and queues the debate skill as that
// session's first message. Source pins against render.ts (no jsdom harness for the picker), like the other
// picker suites, plus a run of the name helper itself.
import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";

const SRC = fs.readFileSync(path.resolve(process.cwd(), "..", "ui", "webview", "render.ts"), "utf8");
const BUTTON = SRC.slice(SRC.indexOf('const debateBtn = el("button", "picker-action");'),
                         SRC.indexOf("actions.appendChild(debateBtn);"));

function nameHelper(): (now: Date) => string {
  const start = SRC.indexOf("function debateSessionName(");
  const end = SRC.indexOf("\n}\n", start) + 2;
  const body = SRC.slice(start, end).replace(/\(now: Date\): string/, "(now)").replace(/\(n: number\)/, "(n)");
  return new Function(body + "\nreturn debateSessionName;")();
}

test("the button sits in the picker's actions row beside Create session", () => {
  assert.ok(BUTTON.length > 0, "debate button block not found");
  assert.match(SRC, /actions\.appendChild\(newSess\);[\s\S]*?const debateBtn = el\("button", "picker-action"\);/);
  assert.match(BUTTON, /debateBtn\.id = "picker-debate-btn";/);
  assert.match(BUTTON, /debateBtn\.textContent = "⚖ Debate";/);
});

test("the first message is the debate skill", () => {
  assert.match(SRC, /const DEBATE_FIRST_MESSAGE = "\/plan-debate";/);
});

test("it always creates a Claude Code session under a minted name, carrying the debate skill as its first message", () => {
  assert.match(BUTTON, /startCreate\(\{ name: debateSessionName\(new Date\(\)\), backend: "sdk", firstMessage: DEBATE_FIRST_MESSAGE,/);
  assert.doesNotMatch(BUTTON, /search\.value/);
  assert.doesNotMatch(BUTTON, /provisionalQueue/);   // the queueing lives in startCreate, so a retry re-queues it
});

test("a refused click leaves the picker's Backend alone: the sdk toggle is picked only after the folder check, before billing is read", () => {
  const refusal = BUTTON.indexOf("return;");
  const pick = BUTTON.indexOf(`.picker-be-opt[data-be="sdk"]`);
  const auth = BUTTON.indexOf("pickerAuthChoice()");
  assert.ok(refusal >= 0 && pick > refusal, "sdk toggle must be clicked after the folder refusal's return");
  assert.ok(auth > pick, "sdk toggle must be clicked before pickerAuthChoice()");
});

const START = SRC.slice(SRC.indexOf("function startCreate("), SRC.indexOf("function onCreateDirMissing("));
const MISSING = SRC.slice(SRC.indexOf("function onCreateDirMissing("), SRC.indexOf("function openPicker("));

test("startCreate keeps firstMessage off the kernel post and queues it AFTER openProvisional empties the queue", () => {
  assert.match(START, /const \{ firstMessage, \.\.\.kernelReq \} = req;/);
  assert.match(START, /postMessage\(\{ type: "createSession", \.\.\.kernelReq,/);
  const open = START.indexOf("openProvisional(req);");
  const queue = START.indexOf("provisionalQueue.push(firstMessage);");
  assert.ok(open >= 0 && queue > open, "queue push must follow openProvisional");
  assert.match(START, /if \(firstMessage && provisionalId\) \{\s*provisionalQueue\.push\(firstMessage\);\s*registerOptimistic\(provisionalId, firstMessage\);/);
  // adoptProvisional still sends every queued text once the real session lands
  assert.match(SRC, /for \(const text of queued\) \{[\s\S]*?type: "sendMessage", id: realId, text, qid/);
});

test("the missing-folder question keeps the first message out of the carried text, and the retry re-sends the same request", () => {
  assert.match(MISSING, /const firstAt = req\?\.firstMessage \? held\.queued\.indexOf\(req\.firstMessage\) : -1;/);
  assert.match(MISSING, /pendingCarry = \[\.\.\.queued, held\.draft\]\.filter\(Boolean\)\.join/);
  assert.doesNotMatch(MISSING, /\[\.\.\.held\.queued, held\.draft\]/);
  assert.match(MISSING, /if \(v === "create"\) \{ startCreate\(req, true\); return; \}/);
});

test("minted names are valid session names and differ second to second", () => {
  const mint = nameHelper();
  const first = mint(new Date(2026, 11, 10, 9, 5, 7));
  const second = mint(new Date(2026, 11, 10, 9, 5, 8));
  assert.equal(first, "debate-1210-090507");
  assert.notEqual(first, second);
  assert.match(first, /^[A-Za-z0-9._-]+$/);
});
