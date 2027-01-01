# Life Chapters · 名人传

English · [简体中文](README.zh-CN.md)

Your agent interviews you about the past year and turns your answers into a year-end reflection. You can also start with notes or a rough draft.

**Copy either message into your agent.** The GitHub link is included. If you've already sent it, just send the lines below it.

## Try it in this chat

```text
https://github.com/lemonguess/life-chapters
Read dist/year-end-interview.txt from this repo and follow it in this chat only.
Interview me for a year-end reflection. Ask one question at a time. Start now.
If you can't read the file, ask me to upload it.
```

The agent might start with “What did a typical day look like for you this year?” Answer in your own words. Say “Skip this” to change topics or “Write the draft now” when you're ready.

## Install it for future chats

```text
https://github.com/lemonguess/life-chapters
Install the entire skills/year-end-interview folder as a user skill for this agent.
Use your skill installer if available. Ask before replacing an existing copy.
Verify that year-end-interview/SKILL.md is in your skills directory.
Tell me how to start the interview, or what prevented installation.
```

Once the agent has loaded the skill, try **“I want to write a year-end reflection”** or **“我要写一篇年终总结”**. You can also call `year-end-interview` by name.

**If the agent can't read the repo**, check that it has access. Sharing a private repository link doesn't grant access. Someone with access can send either file instead.

- **For one chat**, attach [year-end-interview.txt](dist/year-end-interview.txt) and say “Follow the attached instructions and start the interview.”
- **For installation**, zip the [year-end-interview folder](skills/year-end-interview/) and ask the agent to install the attached skill. The agent needs permission to install skills.

## What you can ask for

- “Ask me just three questions. Then write a short letter to my family.”
- “Use these notes for my work review. Keep my contributions separate from the team's.”
- “Interview me in Chinese and write in English.” You can change either language mid-interview. Otherwise the agent follows your speech and defaults to English without a clear signal.

The agent starts with everyday life, then explores one or two stories. It asks what you learned, where you changed your mind, what got easier and what you hope for next year. You choose the reader and tone. By default, the draft opens with the main idea, illustrates it with your experiences and returns to it at the end. You can change the structure separately.

Only Year-End Interview ships today. Broader life reviews and personal planning are future ideas.

## Manual setup and integration

<details>
<summary>Install the skill manually or connect a chat model</summary>

| Host | How to connect |
| --- | --- |
| Agent Skills | Copy the entire [skill directory](skills/year-end-interview/) (including [SKILL.md](skills/year-end-interview/SKILL.md)) into the host's skill search path, keeping its name and subdirectories. For Codex use `~/.codex/skills/year-end-interview/` and for Claude Code use `~/.claude/skills/year-end-interview/`. Reload the host's skill list. |
| Plain chat or a multi-turn model | Use [the portable prompt](dist/year-end-interview.txt) as the system instructions. Pass the speaker's own words separately and preserve the conversation. Without a store, ask for a short handoff to carry into a new chat. |
| Speech and text | Use the same prompt with the optional [call adapter](examples/call.mjs). The host provides transcription, turn detection, model access, display and audio playback. |

Basic interviews need only a conversation. The bundled memory helper, adapter and development checks use Node.js 18+ with built-in modules. The repository contains no model credentials, phone service or hosted data store.

</details>

<details>
<summary>Connect a voice call</summary>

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

</details>

<details>
<summary>Resume interviews with permission</summary>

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

</details>

<details>
<summary>Run checks and extend the skill</summary>

```sh
node tools/build.mjs --check
node --test tests/year-end-interview.test.mjs
```

Each module lives in its own folder under `skills/`. Keep the installable skill self-contained. Edit its `SKILL.md` and run `node tools/build.mjs` to regenerate the year-end text prompt. It omits discovery metadata and the native-only script instruction. Tests use temporary profiles and simulated model responses. They cover contracts and storage behavior without placing calls or requiring an API key.

</details>
