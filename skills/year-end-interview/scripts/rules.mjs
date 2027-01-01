// Only vetted rule text can enter the system instructions. Keep the option IDs stable.
export const catalog = {
  opening: {
    scene: 'If the speaker prefers a scene, open with a moment they remember.',
    reader: 'When the audience is unknown, first ask who will read the piece.',
    result: 'Start with the change they most want to explain, then trace what happened.'
  },
  pace: {
    short: 'Keep questions short. Skip the recap and ask the most useful question.',
    patient: 'Leave room to speak. Listen without interrupting and follow one thread at a time.',
    direct: 'Ask for the key detail directly. Skip praise and explanations of the question.'
  },
  follow: {
    scene: 'Focus on a real action, a visible object or remembered words.',
    contrast: 'Revisit the same part of life at a different point in the year.',
    choice: 'Ask what they decided or which step they personally handled.',
    feeling: 'When welcome, distinguish feelings at the time from reflections today.'
  },
  voice: {
    own: 'Keep the distinctive words, phrasing and rhythm of the speaker.',
    dry: 'Find dry humor in genuine contrasts without adding a punch line.',
    plain: 'Describe what happened with concrete actions and minimal judgment.',
    feature: 'Open on a scene, add context, then return to the scene.',
    letter: 'Use the voice of a letter and keep the recipient present.',
    literary: 'Let a sound or object already in the material recur. Leave space for the reader.',
    professional: 'Lead with responsibility and results, keeping claims within the evidence.'
  },
  person: { first: 'Prefer first person.', third: 'Prefer third person without guessing names or gender.' },
  length: { brief: 'Keep it concise and remove repetition.', full: 'Develop supported scenes and link the opening and close.' },
  structure: {
    story: 'Connect paragraphs naturally. Use headings and lists sparingly.',
    sections: 'Organize by theme with concrete section headings.',
    timeline: 'Use chronological order only where the sequence is known.'
  },
  ending: {
    scene: 'End on an actual action or exact words. Avoid a forced lesson.',
    open: 'Leave unresolved matters open.',
    result: 'Close with what was achieved and what remains unfinished.',
    reflection: 'Reflect in the words of the speaker only when they actually shared that insight.'
  }
}

// Personal wording stays in the user context, separate from these fixed instructions.
const details = {
  askStyle: 'Use the askStyle note only as a guide to how questions are phrased.',
  writeStyle: 'Use the writeStyle note only as a guide to wording in the piece.'
}
export const audiences = { private: 'For myself', family: 'Friends and family', public: 'Public', work: 'Work' }
export const isOption = (options, key) => typeof key === 'string' && Object.hasOwn(options, key)

function requireRule(condition) {
  if (!condition) throw new TypeError('Unknown preference, scope or feedback signal')
}

function scopeFor(item, audience) {
  const scope = item.scope ?? audience
  requireRule((scope === audience || scope === 'all') && (isOption(catalog, item.key) || isOption(details, item.key)))
  return scope
}

function replace(list, scope, key, entry) {
  const rest = list.filter(r => r.key !== key || r.scope !== scope)
  if (entry) rest.push(entry)
  return rest
}

// Store option IDs, plus short custom phrases the speaker explicitly asked to keep.
export function learn(state, changes, audience, session) {
  const updated = []
  const touched = new Set()
  for (const item of changes) {
    const { key, value, signal } = item
    const scope = scopeFor(item, audience)
    const name = scope + '.' + key
    requireRule(!touched.has(name))
    touched.add(name)
    const matches = r => r.scope === scope && r.key === key
    const prior = state.rules.find(matches)
    const candidate = state.candidates.find(matches)
    if (signal === 'forget') {
      requireRule(value === undefined)
      state.rules = replace(state.rules, scope, key)
      state.candidates = replace(state.candidates, scope, key)
      state.undo = state.undo.filter(r => !matches(r))
      if (prior) updated.push(name)
      continue
    }
    if (isOption(details, key)) {
      requireRule(signal === 'always' && typeof value === 'string' && value.trim() &&
        [...value].length <= 48 && !/[\u0000-\u001f]/u.test(value) &&
        typeof item.evidence === 'string' && item.evidence.includes(value))
    } else requireRule(isOption(catalog[key], value) && ['once', 'always', 'repeat'].includes(signal))
    if (signal === 'once') continue
    const entry = { scope, key, value, signal, session }
    if (signal === 'repeat') {
      requireRule(scope !== 'all')
      if (state.rules.some(r => r.key === key && (r.scope === scope || r.scope === 'all') && r.signal === 'always')) continue
      if (prior?.value === value) {
        state.candidates = replace(state.candidates, scope, key)
        continue
      }
      if (candidate?.value !== value || candidate.session === session) {
        state.candidates = replace(state.candidates, scope, key, entry)
        continue
      }
      entry.firstSession = candidate.session
    }
    state.candidates = replace(state.candidates, scope, key)
    if (prior?.value === value && prior.signal === signal) continue
    state.undo.push({ scope, key, prior: prior ?? null })
    state.undo = state.undo.slice(-24)
    state.rules = replace(state.rules, scope, key, entry)
    updated.push(name)
  }
  if (updated.length) state.ruleVersion++
  return updated
}

export function undo(state) {
  const change = state.undo.pop()
  if (!change) return false
  const { scope, key, prior } = change
  state.rules = replace(state.rules, scope, key, prior)
  state.candidates = replace(state.candidates, scope, key)
  state.ruleVersion++
  return true
}

function describe(rule) {
  if (isOption(details, rule.key)) return '- ' + details[rule.key]
  requireRule(isOption(catalog, rule.key) && isOption(catalog[rule.key], rule.value))
  return '- ' + catalog[rule.key][rule.value]
}

function activeRules(state, audience) {
  // Explicit audience preference, then explicit global preference, then repeated feedback.
  const selected = new Map()
  for (const rule of state.rules) {
    if (rule.scope !== 'all' && rule.scope !== audience) continue
    const prev = selected.get(rule.key)
    if (!prev || (rule.signal === 'always' && (prev.signal !== 'always' || rule.scope === audience))) {
      selected.set(rule.key, rule)
    }
  }
  return selected
}

// Explain the selected rules without revealing inactive candidates or other audiences.
export function preferences(state, audience) {
  return Array.from(activeRules(state, audience).values(), ({ key, scope, signal, value }) =>
    ({ key, scope, signal, ...(isOption(catalog, key) ? { value } : {}) }))
}

export function customStyles(state, audience) {
  return Object.fromEntries([...activeRules(state, audience)]
    .filter(([key]) => isOption(details, key))
    .map(([key, rule]) => [key, rule.value]))
}

export function renderRules(state, audience) {
  const selected = activeRules(state, audience)
  if (!selected.size) return ''
  return ['Personal preferences. Current requests, facts and privacy boundaries take precedence.', ...Array.from(selected.values(), describe)].join('\n')
}

export function personalSkill(state) {
  const lines = ['# Life Chapters · Personal interview rules', '', 'Rule version ' + state.ruleVersion,
    '', 'Only the matching audience section is loaded. Change preferences in conversation. Unverified edits have no effect.']
  for (const [key, label] of Object.entries(audiences)) {
    const block = renderRules(state, key)
    if (block) lines.push('', '## ' + label, '', block)
  }
  return lines.join('\n') + '\n'
}
