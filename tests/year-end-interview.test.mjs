import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterview, createReadback, voiceContract } from '../examples/call.mjs'
import { openMemory } from '../skills/year-end-interview/scripts/memory.mjs'
import { catalog } from '../skills/year-end-interview/scripts/rules.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const modulePath = 'skills/year-end-interview'
const read = name => readFileSync(join(root, name), 'utf8').replaceAll('\r\n', '\n')
const instructions = read('dist/year-end-interview.txt')
const skill = read(modulePath + '/SKILL.md')
const nonEnglish = /\p{Script=Han}/u
// Localized test inputs only. No profiles, real conversations or draft fixtures are bundled.
const zh = {
  trigger: '我要写一篇年终总结', alias: '帮我写年终总结', note: '测试条目甲',
  next: '测试条目乙', shorter: '以后请问短一点', custom: '保留原词',
  legacy: '旧版', ask: '要朗读吗？', switch: '请用英语交流，中文成稿'
}

function setup(t, mode = 'full') {
  const path = mkdtempSync(join(tmpdir(), 'chapters-test-'))
  t.after(() => rmSync(path, { recursive: true, force: true }))
  const config = { root: path, profile: 'example', year: 2040, audience: 'private' }
  const open = (overrides = {}) => openMemory({ ...config, ...overrides })
  const memory = open()
  if (mode) memory.configure(mode)
  const file = (name = 'profile.json') => join(path, config.profile, name)
  const raw = name => readFileSync(file(name), 'utf8')
  return { open, memory, file, raw, path }
}

const record = (text, kind = 'event') => ({ kind, text, evidence: text })
const rule = (value = 'short', signal = 'always') => ({ key: 'pace', value, signal, evidence: zh.shorter })
const update = (memory, changes) => memory.apply(memory.read().revision, changes)
const turn = (text, options = {}) => ({ type: 'turn', text, ...options })
const reply = (kind, text, changes) => JSON.stringify({ kind, text, changes })
function host(memory, ...responses) {
  const requests = []
  const session = createInterview({
    instructions, memory,
    call(messages, { signal }) {
      requests.push({ messages, signal })
      const next = responses.shift()
      return typeof next === 'function' ? next() : next
    }
  })
  return { ...session, requests }
}

test('the installable and portable prompts share the same interview and language rules', () => {
  const [, body] = skill.split('\n---\n')
  assert.match(skill, /^---\nname: year-end-interview\n/)
  for (const trigger of [zh.trigger, zh.alias]) assert.ok(skill.includes(trigger))
  assert.doesNotMatch(body + instructions + voiceContract, nonEnglish)
  const lines = body.trim().split('\n').filter(line => !line.startsWith('- **Native storage.**'))
  assert.equal(instructions, lines.join('\n') + '\n')
  assert.doesNotMatch(instructions, /scripts\/memory|references\/memory/)
  for (const words of ['explicit language choice', 'Switch naturally', 'Use English only',
    'one question per turn', 'learning, reflection and progress', 'hope for next year',
    'whole–parts–whole', 'read the finished piece aloud']) assert.ok(instructions.includes(words), words)
})

test('UI, script messages, preference text and host contracts default to English', t => {
  const { memory, raw } = setup(t)
  for (const file of ['agents/openai.yaml', 'scripts/rules.mjs', 'scripts/memory.mjs', 'references/memory.md']) {
    assert.doesNotMatch(read(modulePath + '/' + file), nonEnglish)
  }
  assert.doesNotMatch(read('examples/call.mjs') + read('tools/build.mjs'), nonEnglish)
  for (const [key, values] of Object.entries(catalog)) {
    for (const value of Object.keys(values)) update(memory, { learn: [{ key, value, signal: 'always' }] })
  }
  const state = memory.read()
  assert.equal(state.ruleSource, 'personal.skill.md')
  assert.doesNotMatch(memory.contract(state) + state.instructions + raw('personal.skill.md'), nonEnglish)
  assert.match(state.instructions, /Personal preferences/)
})

test('the paired guides have matching links, examples and coverage', () => {
  const en = read('README.md')
  const cn = read('README.zh-CN.md')
  assert.ok(en.includes('](README.zh-CN.md)') && cn.includes('](README.md)'))
  const code = body => body.match(/```[\s\S]*?```/g)
  const links = body => [...body.matchAll(/\]\(([^)]+)\)/g)].map(m => m[1])
  assert.deepEqual(code(en), code(cn))
  assert.deepEqual(links(en).slice(1), links(cn).slice(1))
  for (const href of [...links(en), ...links(cn)]) assert.ok(existsSync(join(root, href)), href)
  assert.equal(en.match(/^## /gm).length, cn.match(/^## /gm).length)
  assert.match(en, /Only Year-End Interview ships today/)
})

test('ask does not create files, habits excludes stories and off suppresses retrieval', t => {
  const { memory, path, raw } = setup(t, null)
  assert.equal(memory.read().mode, 'ask')
  assert.deepEqual(readdirSync(path), [])
  memory.configure('habits')
  assert.throws(() => update(memory, { add: [record(zh.note)] }), /full mode/)
  update(memory, { learn: [rule()] })
  assert.doesNotMatch(raw(), nonEnglish)
  assert.match(memory.read().instructions, /questions short/)
  memory.configure('off')
  assert.equal(memory.read().instructions, '')
  assert.throws(() => update(memory, { learn: [rule()] }), /disabled/)
})

test('a schema 1 profile survives a language change without a write on read', t => {
  const { memory, open, raw, file } = setup(t)
  update(memory, { add: [record(zh.note)], learn: [rule(),
    { key: 'writeStyle', value: zh.custom, signal: 'always', evidence: zh.custom }] })
  assert.equal(JSON.parse(raw()).schema, 1)
  writeFileSync(file('personal.skill.md'), zh.legacy)
  const before = raw()
  const other = open()
  const s = other.read()
  assert.equal(s.ruleSource, 'compiled')
  assert.equal(s.entries[0].text, zh.note)
  assert.equal(s.styleNotes.writeStyle, zh.custom)
  assert.doesNotMatch(s.instructions, nonEnglish)
  assert.equal(raw(), before)
  assert.equal(raw('personal.skill.md'), zh.legacy)
  update(other, { add: [record(zh.next)], remove: [s.entries[0].id] })
  assert.equal(other.read().ruleSource, 'personal.skill.md')
  assert.doesNotMatch(raw('personal.skill.md'), nonEnglish)
  assert.deepEqual(open().read().entries.map(e => e.text), [zh.next])
  assert.ok(!raw().includes(zh.note))
})

test('years and audiences isolate notes, users never share preferences', t => {
  const { memory, open } = setup(t)
  update(memory, { add: [record(zh.note)], learn: [rule()] })
  const later = open({ year: 2041 }).read()
  assert.deepEqual(later.entries, [])
  assert.equal(later.instructions, memory.read().instructions)
  for (const options of [{ profile: 'other' }, { audience: 'public' }, { audience: 'work' }]) {
    const other = open(options)
    assert.equal(other.read().instructions, '')
    assert.deepEqual(other.read().entries, [])
  }
  assert.throws(() => open({ profile: '../other' }), /opaque profile/)
  assert.throws(() => update(open({ year: '-' }), { add: [record('x')] }), /known year/)
  assert.throws(() => update(open({ audience: 'public' }), { remove: [memory.read().entries[0].id] }), /withdraw/)
})

test('feedback needs separate visits, explicit instructions take precedence and undo is bounded', t => {
  const { memory, open, raw } = setup(t)
  const before = raw()
  update(memory, { learn: [rule('direct', 'once')] })
  assert.equal(raw(), before)
  const signal = { learn: [rule('direct', 'repeat')] }
  update(memory, signal)
  update(memory, signal)
  assert.equal(memory.read().instructions, '')
  update(open(), signal)
  assert.match(memory.read().instructions, /directly/)
  update(memory, { learn: [rule('short')] })
  update(open(), signal)
  update(open(), signal)
  assert.match(memory.read().instructions, /questions short/)
  assert.equal(memory.undo().undone, true)
  assert.match(memory.read().instructions, /directly/)
  for (let i = 0; i < 30; i++) update(memory, { learn: [rule(i % 2 ? 'short' : 'patient')] })
  assert.equal(JSON.parse(raw()).undo.length, 24)
  update(memory, { learn: [{ key: 'pace', signal: 'forget' }] })
  assert.equal(memory.undo().undone, false)
  assert.doesNotMatch(raw(), /"pace"/)
})

test('a mixed-language turn and its source evidence stay in the user channel', async t => {
  const { memory, open, raw } = setup(t)
  const first = host(memory, reply('pause', 'OK', { add: [record(zh.note)], learn: [rule()] }))
  const utterance = zh.note + ' ' + zh.shorter
  const packet = await first.accept(turn(utterance))
  assert.deepEqual(packet, { kind: 'pause', say: 'OK', display: '' })
  assert.ok(!raw().includes(zh.shorter))
  first.close()
  const next = host(open(), reply('reply', 'OK'), reply('article', zh.next))
  await next.accept(turn(zh.switch))
  const messages = next.requests[0].messages
  assert.match(messages[0].content, /language choices/)
  assert.doesNotMatch(messages[0].content, nonEnglish)
  assert.ok(messages[1].content.includes(zh.note) && messages[1].content.includes(zh.switch))
  const article = await next.accept(turn('Finish'))
  assert.equal(article.say, '')
  assert.equal(article.display, zh.next)
  assert.ok(!raw().includes(zh.next))
})

test('unsupported keys, invented quotes and unmatched evidence never cause partial writes', async t => {
  const { memory, raw } = setup(t)
  const original = raw()
  for (const changes of [
    { add: [record('x')], mode: 'full' },
    { add: [record('x')], learn: [rule()] },
    { add: [{ ...record('x', 'quote'), text: 'y' }] },
    { learn: [{ ...rule(), key: '__proto__', evidence: 'xx' }] },
    { add: [record('x')], learn: [{ ...rule(), value: 'unlisted', evidence: 'xx' }] }
  ]) {
    await assert.rejects(host(memory, reply('reply', 'OK', changes)).accept(turn('xx')))
    assert.equal(raw(), original)
  }
})

test('interrupted turns, silence and opt-out cannot persist updates', async t => {
  const { memory, raw } = setup(t)
  const before = raw()
  let resolve
  const pending = new Promise(done => { resolve = done })
  const s = host(memory, pending, reply('reply', 'OK'))
  assert.equal(await s.accept({ type: 'partial', text: 'x' }), null)
  assert.equal(await s.accept({ type: 'silence' }), null)
  const first = s.accept(turn(zh.note))
  await s.accept({ type: 'interrupt' })
  resolve(reply('reply', 'OK', { add: [record(zh.note)] }))
  assert.equal(await first, null)
  await s.accept(turn('skip', { remember: false }))
  assert.equal(s.requests.length, 2)
  assert.equal(s.requests[0].signal.aborted, true)
  assert.equal(raw(), before)
})

test('clearing a profile blocks stale writes and stale replies', async t => {
  const { memory, open, raw } = setup(t)
  update(memory, { add: [record(zh.note)] })
  const original = memory.read()
  const s = host(memory, () => {
    open().erase()
    return reply('reply', 'old')
  }, reply('reply', 'new'))
  await assert.rejects(s.accept(turn(zh.next)), /Profile changed/)
  await s.accept(turn('new'))
  assert.doesNotMatch(JSON.stringify(s.requests[1]), nonEnglish)
  assert.doesNotMatch(raw(), nonEnglish)
  memory.configure('full')
  assert.throws(() => memory.apply(original.revision, { add: [record('x')] }), /changed/)
})

test('cancellation only processes requested withdrawals', async t => {
  const { memory, raw } = setup(t)
  update(memory, { add: [record(zh.note)] })
  const s = host(memory, reply('stop', 'OK', {
    remove: [memory.read().entries[0].id], add: [record(zh.next)]
  }))
  assert.equal((await s.accept(turn(zh.next))).kind, 'stop')
  assert.doesNotMatch(raw(), nonEnglish)
  await assert.rejects(s.accept(turn('x')), /closed/)
})

test('readback offers once, honors refusal and reproduces only the delivered text', () => {
  const article = { kind: 'article', display: [zh.note, zh.next].join('\n\n') }
  const play = createReadback(article)
  assert.equal(play('ask', zh.ask), zh.ask)
  assert.equal(play('ask'), '')
  assert.equal(play('read'), article.display)
  assert.equal(play('read'), '')
  const decline = createReadback(article)
  assert.equal(decline('skip'), '')
  assert.equal(decline('read'), '')
  assert.equal(createReadback(article)('read'), article.display)
  assert.throws(() => createReadback({ kind: 'note', display: 'x' }))
})

test('a fresh CLI process can inspect a prior visit using the original storage variables', t => {
  const { memory, path } = setup(t)
  update(memory, { add: [record(zh.note)] })
  const cli = join(root, modulePath, 'scripts/memory.mjs')
  const result = spawnSync(process.execPath, [cli, 'history', '2040', 'private'], {
    env: { ...process.env, YEAR_END_HOME: path, YEAR_END_PROFILE: 'example' }, encoding: 'utf8'
  })
  assert.equal(result.status, 0)
  const data = JSON.parse(result.stdout)
  assert.notEqual(data.session, memory.read().session)
  assert.equal(data.entries[0].text, zh.note)
})
