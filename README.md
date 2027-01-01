# Life Chapters · 名人传

English · [简体中文](README.zh-CN.md)

**Talk through a year. Leave with a piece that sounds like you.** Life Chapters is a collection of conversational skills for personal reflection. The first module turns a conversation, a few notes or a rough draft into a year-end piece for a specific reader.

| Module | Availability |
| --- | --- |
| [Year-End Interview](skills/year-end-interview/SKILL.md) | Available for text and voice-enabled hosts. The stable skill ID is `year-end-interview`. |
| Life review across multiple chapters | A future direction for connecting periods of life, relationships and changing perspectives. |
| Personal planning | A future direction for exploring choices and next steps. |

Only Year-End Interview ships today. Its question about hopes for next year belongs to the reflection. Longer-term life review and planning remain project goals.

## Start a conversation

Ask “I want to write a year-end reflection.” You can also use “我要写一篇年终总结” or invoke `year-end-interview` explicitly. If you already have material, paste it and say who the piece is for. Ask for a draft whenever you are ready.

- The interviewer first gets a sense of everyday life, then explores one or two stories. It asks one question at a time, changes topic when a thread stalls and respects skipped subjects.
- A full interview covers learning, reflection and progress. Near the end it checks hopes for next year, the reader and the voice, skipping anything already known. You can set a question limit or stop early.
- The piece opens with the year's main thread, develops related themes and returns to the opening or a stated hope. That structure is independent of the voice. Choose a private reflection, letter, public profile, work review or another format. You can ask for a different structure.
- **Language** follows your explicit choices first. You can interview in one language and write in another, or switch mid-conversation. Otherwise the interviewer follows your own speech and uses English when it has no language signal. A quotation or a pasted sample does not switch languages on its own.

## Choose a host

| Host | How to connect |
| --- | --- |
| Agent Skills | Copy the entire [skill directory](skills/year-end-interview/) into the host's skill search path, keeping its name and subdirectories. For Codex use `~/.codex/skills/year-end-interview/` and for Claude Code use `~/.claude/skills/year-end-interview/`. Reload the host's skill list. |
| Plain chat or a multi-turn model | Use [the portable prompt](dist/year-end-interview.txt) as the system instructions. Pass the speaker's own words separately and preserve the conversation. Without a store, ask for a short handoff to carry into a new chat. |
| Speech and text | Use the same prompt with the optional [call adapter](examples/call.mjs). The host provides transcription, turn detection, model access, display and audio playback. |

Basic interviews need only a conversation. The bundled memory helper, adapter and development checks use Node.js 18+ with built-in modules. The repository contains no model credentials, phone service or hosted data store.

## Connect a call

Run from the repository root as an ES module. Supply `call(messages, { signal })` from your host. It must return the complete JSON string requested by the adapter. Assemble streamed output before returning it.

```js
import { readFile } from 'node:fs/promises'
import { createInterview } from './examples/call.mjs'

const instructions = await readFile('./dist/year-end-interview.txt', 'utf8')

export function startInterview(call, memory) {
  return createInterview({ instructions, call, memory })
}
```

1. Start one instance with `const interview = startInterview(call, memory)`. Omit `memory` for an in-session conversation. Send a complete, deduplicated turn with `await interview.accept({ type: 'turn', text })`.
2. A `null` result needs no output. Speak `say` for `reply`, `pause` and `stop`. Show `display` for `article` and `note`. An article can be an edit, so keep earlier versions unless the speaker asks to replace them.
3. `partial` and `silence` do not call the model. On `interrupt` or `disconnect`, stop playback and send the event so the adapter cancels the pending reply. A pause allows continuation. Cancellation or `interview.close()` ends the instance.
4. For optional narration, import `createReadback` from the same adapter and call `const playback = createReadback(result)` for the approved full article. The host can speak `playback('ask', localizedQuestion)` once. Use `playback('read')` only on explicit consent, or `playback('skip')` to decline. Skip the question when the preference is known or questions are disallowed. Discard the function on an edit or close. Playback returns the exact approved text without another model call.

## Resume with permission

The optional [local memory module](skills/year-end-interview/scripts/memory.mjs) keeps the original profile format and location. Each new visit reuses the same trusted profile, year and audience with a new session ID. Pass the result of `openVisit` as `memory` above.

```js
import { openMemory } from './skills/year-end-interview/scripts/memory.mjs'

export function openVisit({ root, profile, year, audience, choice }) {
  const memory = openMemory({ root, profile, year, audience })
  if (choice && memory.status().mode === 'ask') memory.configure(choice)
  return memory
}
```

| Setting | Meaning |
| --- | --- |
| `ask` | Initial state. No interview is saved until the speaker chooses. |
| `full` | Save approved highlights, unfinished topics and interview or writing preferences. |
| `habits` | Save interview and writing preferences only. |
| `off` | Stop using and updating the existing profile. Previously stored data remains. |

- The host supplies the storage root, opaque profile ID and explicit choice. Keep the data outside the repository. Use `private`, `family`, `public` or `work` for the audience, and a four-digit year or `-` for preferences only. Start a new instance when switching accounts, audiences or years. Switching languages needs no new profile.
- An explicit lasting preference takes effect immediately. Repeated feedback becomes a default after two separate interviews. A one-off edit stays local to the request. The speaker can inspect, correct, withdraw, undo a preference or clear the profile. See [storage commands and boundaries](skills/year-end-interview/references/memory.md).
- With memory enabled, the model can return `changes` alongside `kind` and `text` in the same call. The adapter checks scope, revision and evidence before writing. A person should review important facts. For a turn without long-term context or updates, pass `remember: false`. Use `recallAll: true` for a complete in-scope review when the context budget permits.
- Local files are **plaintext** under `~/.local/share/year-end-interview/local/` by default. Authorized excerpts go to the host's model. This helper does not archive full calls or drafts. Host chat logs, backups and model retention are separate. Shared deployments need account isolation and their own storage layer for cross-device access.

## Verify or extend

```sh
node tools/build.mjs --check
node --test tests/year-end-interview.test.mjs
```

Each module lives in its own folder under `skills/`. Keep the installable skill self-contained. Edit its `SKILL.md` and run `node tools/build.mjs` to regenerate the year-end text prompt. It omits discovery metadata and the native-only script instruction. Tests use temporary profiles and simulated model responses. They cover contracts and storage behavior without placing calls or requiring an API key.
