// Build the plain prompt from the installable module without copying local data.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const source = new URL('../skills/year-end-interview/SKILL.md', import.meta.url)
const directory = new URL('../dist/', import.meta.url)
const target = new URL('year-end-interview.txt', directory)
const skill = readFileSync(source, 'utf8').replaceAll('\r\n', '\n')
const end = skill.indexOf('\n---\n', 4)
if (!skill.startsWith('---\nname: year-end-interview\n') || end === -1) {
  throw new Error('Missing or incorrect skill metadata')
}
const body = skill.slice(end + 5).trim().split('\n')
const lines = body.filter(line => !line.startsWith('- **Native storage.**'))
const prompt = lines.join('\n') + '\n'
if (body.length - lines.length !== 1 || /references\/memory\.md|scripts\/memory\.mjs/.test(prompt)) {
  throw new Error('Verify native-only storage instructions before publishing')
}
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8').replaceAll('\r\n', '\n') !== prompt) {
    throw new Error('The portable prompt is out of date. Run node tools/build.mjs.')
  }
} else {
  mkdirSync(directory, { recursive: true })
  writeFileSync(target, prompt, 'utf8')
}
