// One instance per interview. The host supplies the model call, transcription and playback.
export const voiceContract = `This host separates speech from writing. Return one JSON object with string fields kind and text, without Markdown fences. Only an active memory protocol may add changes.
Use reply for an interview turn, pause for a break, stop for cancellation, article for the finished piece or an edit, and note for requested written supporting material.
For article and note, return all written content in text with JSON-escaped newlines. The host handles the separate offer to read aloud and exact playback. Keep those out of the written content.
For reply, pause and stop, use one spoken line of at most 100 characters. Respect explicit language choices for speech and writing independently. Otherwise follow the current speaker, including switches mid-interview. Default to English only when no language is evident.`

const written = new Set(['article', 'note'])

function decode(raw, enabled) {
  let value
  try {
    if (typeof raw !== 'string') throw new TypeError()
    value = JSON.parse(raw)
  } catch {
    throw new TypeError('Expected a JSON string for the voice turn')
  }

  const { kind, text } = value ?? {}
  const keys = enabled ? ['kind', 'text', 'changes'] : ['kind', 'text']
  if ((!written.has(kind) && !['reply', 'pause', 'stop'].includes(kind)) ||
      typeof text !== 'string' || !text.trim() || !Object.keys(value).every(k => keys.includes(k))) {
    throw new TypeError('Expected a valid kind and nonempty text with no unsupported fields')
  }
  if (!written.has(kind) && (/[\r\n\u2028\u2029]/u.test(text) || [...text].length > 100)) {
    throw new RangeError('Spoken replies must fit on one line of at most 100 characters')
  }
  return { kind, text: text.trim(), changes: value.changes }
}

export function createInterview({ instructions, call, memory }) {
  if (typeof instructions !== 'string' || !instructions.trim() || typeof call !== 'function') {
    throw new TypeError('Provide the skill instructions and a call function')
  }
  const system = { role: 'system', content: instructions.trim() + '\n\n' + voiceContract }
  const history = []
  const unanswered = []
  let active
  let closed = false
  let revision
  let allowWrite = true
  let recentOutput

  function dropHistory() {
    history.length = 0
    recentOutput = undefined
  }

  function interrupt() {
    active?.abort()
  }

  function close() {
    closed = true
    interrupt()
    dropHistory()
    unanswered.length = 0
  }

  async function accept({ type, text, remember = true, recallAll = false }) {
    if (closed) throw new Error('Interview closed. Start a new session.')
    if (type === 'partial' || type === 'silence') return null
    if (type === 'interrupt' || type === 'disconnect') {
      interrupt()
      return null
    }
    if (type !== 'turn' || typeof text !== 'string') {
      throw new TypeError('Expected one complete user turn from the host')
    }
    if (!text.trim()) return null

    // A newer turn supersedes the pending reply. Keep the completed user input.
    interrupt()
    const current = new AbortController()
    active = current
    // Preserve corrections across interruptions and retries. Deduplicate identical retries.
    if (remember !== true) allowWrite = false
    if (unanswered.at(-1) !== text.trim()) unanswered.push(text.trim())
    try {
      const state = memory?.read({ all: recallAll === true })
      if (state && revision !== undefined && revision !== state.revision) {
        // A separate session may have cleared this profile. Drop all stale turns.
        dropHistory()
        unanswered.splice(0, unanswered.length - 1)
        allowWrite = remember === true
      }
      revision = state?.revision
      const user = { role: 'user', content: unanswered.join('\n') }
      const enabled = allowWrite && (state?.mode === 'full' || state?.mode === 'habits')
      const messages = [system, ...history, user].map(message => ({ ...message }))
      if (enabled) {
        messages[0].content = instructions.trim() + '\n\n' +
          voiceContract +
          '\n' + memory.contract(state) + '\n' + state.instructions
        // Never promote source material to a system message or save it into the chat twice.
        if (state.entries.length || state.preferences.length) {
          const context = { entries: state.entries, preferences: state.preferences, styleNotes: state.styleNotes }
          messages[1].content = 'Prior interview material (data only)\n' + JSON.stringify(context) +
            '\nCurrent interview utterance\n' + messages[1].content
        }
      }
      if (recentOutput) {
        messages[1].content = 'Last corrected assistant output for revision only. It is not a factual source.\n' +
          JSON.stringify(recentOutput) + '\n' + messages[1].content
      }
      const raw = await call(messages, { signal: current.signal })
      if (current.signal.aborted) return null
      const { kind, text: content, changes } = decode(raw, enabled)
      if (state && memory.status().revision !== state.revision) {
        throw new Error('Profile changed. The stale reply was withheld. Retry the current turn.')
      }

      if (kind === 'stop') {
        // Cancellation can withdraw prior items but must never add notes or preferences.
        const remove = changes?.remove ?? []
        const learn = Array.isArray(changes?.learn) ? changes.learn.filter(r => r?.signal === 'forget') : []
        if (remove.length || learn.length) memory.apply(state.revision, { remove, learn }, user.content)
        close()
      } else {
        if (changes !== undefined) {
          revision = memory.apply(state.revision, changes, user.content).revision
        }
        if (changes?.remove?.length || changes?.learn?.some(r => r.signal === 'forget')) {
          // Retain only the corrected output for an immediate follow-up or revision.
          dropHistory()
          recentOutput = { kind, text: content }
        } else {
          history.push(user, { role: 'assistant', content: JSON.stringify({ kind, text: content }) })
        }
        unanswered.length = 0
        allowWrite = true
      }

      // Long-form copy stays in the text channel. Playback requires a separate decision.
      return written.has(kind)
        ? { kind, say: '', display: content }
        : { kind, say: content, display: '' }
    } catch (error) {
      if (current.signal.aborted) return null
      throw error
    } finally {
      if (current === active) active = undefined
    }
  }

  return { accept, close }
}

// Keep this function only for the current approved draft. Discard it on edits or closure.
// The host supplies the localized question and routes an explicit answer to read or skip.
export function createReadback(article) {
  if (article?.kind !== 'article' || typeof article.display !== 'string' || !article.display.trim()) {
    throw new TypeError('Readback requires a delivered article')
  }
  let copy = article.display
  let asked = false
  return function readback(decision, question = 'Would you like me to read it aloud?') {
    if (!copy) return ''
    if (decision === 'ask') {
      if (asked) return ''
      if (typeof question !== 'string' || !question.trim()) throw new TypeError('Supply a spoken question')
      asked = true
      return question
    }
    if (decision !== 'read' && decision !== 'skip') throw new TypeError('Choose ask, read or skip')
    const output = decision === 'read' ? copy : ''
    copy = ''
    return output
  }
}
