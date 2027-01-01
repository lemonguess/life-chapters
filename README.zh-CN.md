# 名人传 · Life Chapters

[English](README.md) · 简体中文

把这一年讲给 Agent 听，它会根据你的回答写一篇年终总结。手边有笔记或初稿，也可以直接发给它。

**下面两段任选一段，整段复制给 Agent。** 里面已经带了 GitHub 地址。链接发过了，就只发链接下面的文字。

## 先聊一次，不用安装

```text
https://github.com/lemonguess/life-chapters
Read dist/year-end-interview.txt from this repo and follow it in this chat only.
Interview me for a year-end reflection. Ask one question at a time. Start now.
If you can't read the file, ask me to upload it.
```

想用中文开场，可以在消息末尾加一句「请用中文采访我」。Agent 可能会问「今年你平常的一天是怎么过的？」照常聊天就好。说「换个话题」就能跳过，说「现在写吧」就能看初稿。

## 装好，以后随时用

```text
https://github.com/lemonguess/life-chapters
Install the entire skills/year-end-interview folder as a user skill for this agent.
Use your skill installer if available. Ask before replacing an existing copy.
Verify that year-end-interview/SKILL.md is in your skills directory.
Tell me how to start the interview, or what prevented installation.
```

安装并加载后，直接说 **「我要写一篇年终总结」** 就能开始。也可以点名使用 `year-end-interview`。

**Agent 打不开链接怎么办？** 发私有仓库链接不会自动授予访问权限。有权限的人可以直接发文件。

- **只聊一次**，把 [year-end-interview.txt](dist/year-end-interview.txt) 作为附件发给 Agent，说「按附件里的说明，开始采访我」。
- **想安装**，把整个 [year-end-interview 文件夹](skills/year-end-interview/) 压成 ZIP 发给 Agent，请它安装附件里的技能。Agent 需要有安装权限。

## 还可以这样说

- 「只问我三个问题，然后帮我写一封简短的家书。」
- 「用这些笔记帮我写年终述职，把我做的事和团队的成果分开写。」
- 「用中文采访我，用英文写。」采访和成稿的语言都可以中途改。没指定时跟随你说话的语言，没有线索才用英语。

Agent 会先问你的日常，再挑一两件事细聊，比如你学到了什么、对什么事改了看法、做什么更得心应手了、明年有什么期待。写给谁、用什么口吻，由你决定。文章默认用总分总结构，开头点题，中间用具体经历展开，结尾呼应开头。文风和结构可以分开指定。

目前只提供年终采访。跨阶段的人生回顾和个人规划还在设想中。

## 手动安装与开发接入

<details>
<summary>手动安装技能，或接入聊天模型</summary>

| 宿主 | 如何接入 |
| --- | --- |
| Agent Skills | 将整个[技能目录](skills/year-end-interview/)（包括 [SKILL.md](skills/year-end-interview/SKILL.md)）复制到宿主的技能搜索路径，保留目录名和子目录。Codex 可放在 `~/.codex/skills/year-end-interview/`，Claude Code 可放在 `~/.claude/skills/year-end-interview/`。重新加载技能列表。 |
| 普通聊天或多轮模型 | 将[纯文本指令](dist/year-end-interview.txt)设为系统指令，把讲述者的原话单独传入并保留上下文。没有存储时可以请它整理一段简短的续聊说明，带到新会话。 |
| 语音与文字双通道 | 同一份纯文本指令配合可选的 [call 适配器](examples/call.mjs)。宿主提供转写、发言结束判断、模型调用、文字展示和语音播放。 |

基本采访只需要对话。随附的记忆模块、适配器和开发检查使用 Node.js 18 及以上版本的内置模块。仓库不附带模型凭据、电话服务或托管存储。

</details>

<details>
<summary>接入语音通话</summary>

在仓库根目录按 ES 模块运行。宿主提供 `call(messages, { signal })`，按适配器要求返回完整的 JSON 字符串。流式模型先拼完一轮再返回。

```js
import { readFile } from 'node:fs/promises'
import { createInterview } from './examples/call.mjs'

const instructions = await readFile('./dist/year-end-interview.txt', 'utf8')

export function startInterview(call, memory) {
  return createInterview({ instructions, call, memory })
}
```

1. 用 `const interview = startInterview(call, memory)` 为每场采访创建一个实例。只在本场聊天可以省略 `memory`。通过 `await interview.accept({ type: 'turn', text })` 传入合并、去重后的完整发言。
2. 返回 `null` 时不用输出。`reply`、`pause` 和 `stop` 朗读 `say`。`article` 和 `note` 展示 `display`。文章也可能是局部修改，除非用户要求替换，否则保留原稿。
3. `partial` 和 `silence` 不调用模型。遇到 `interrupt` 或 `disconnect`，宿主停止播放并传入对应事件，让适配器取消在途回复。暂停后可继续，取消或调用 `interview.close()` 则结束实例。
4. 需要朗读时，从同一适配器导入 `createReadback`，对确认过的完整稿件调用 `const playback = createReadback(result)`。宿主用 `playback('ask', localizedQuestion)` 按当前语言单独询问一次。本人同意才调用 `playback('read')`，拒绝则用 `playback('skip')`。已知道意愿或不允许再提问时，跳过询问。改稿或结束后丢弃旧函数。朗读直接返回定稿原文，不再调用模型。

</details>

<details>
<summary>经授权保存要点和偏好，接着上次聊</summary>

可选的[本地记忆模块](skills/year-end-interview/scripts/memory.mjs)沿用原档案格式和位置。每场续访使用相同的可信档案标识、年度与读者，生成新的场次 ID。将 `openVisit` 的返回值作为上面的 `memory` 传入。

```js
import { openMemory } from './skills/year-end-interview/scripts/memory.mjs'

export function openVisit({ root, profile, year, audience, choice }) {
  const memory = openMemory({ root, profile, year, audience })
  if (choice && memory.status().mode === 'ask') memory.configure(choice)
  return memory
}
```

| 模式 | 含义 |
| --- | --- |
| `ask` | 初始状态。本人选择前不保存采访内容。 |
| `full` | 保存获准的要点、未讲完的话题以及采访和写作偏好。 |
| `habits` | 仅保存采访和写作偏好。 |
| `off` | 停止使用和更新既有档案，原资料仍保留。 |

- 存储根目录、非实名档案标识和用户明确选择由宿主提供。资料应保存在仓库外。读者用 `private`、`family`、`public` 或 `work`，年份用四位数字。仅用偏好时年份可传 `-`。换账号、读者或年度时新建实例。切换语言不需要另建档案。
- 明确的长期偏好立即生效。同类反馈在两场独立采访中出现后才成为默认。一次性修改只影响当前请求。本人可以查看、更正、撤回、撤销习惯变更或清空档案。详见[存储命令和边界](skills/year-end-interview/references/memory.md)。
- 启用记忆后，模型可以在同一次调用中随 `kind` 和 `text` 返回 `changes`。适配器写入前校验范围、版本和依据。重要事实仍需本人核对。本轮不用长期资料也不更新时传 `remember: false`。上下文容量允许且需要回顾范围内全部材料时，传 `recallAll: true`。
- 本地文件默认以**明文**保存在 `~/.local/share/year-end-interview/local/`。获准的片段会交给宿主模型。此模块不归档整通对话或草稿。宿主聊天记录、备份和模型服务的数据留存由各自管理。多用户部署需要隔离账户，跨设备使用还需自备存储服务。

</details>

<details>
<summary>验证与扩展</summary>

```sh
node tools/build.mjs --check
node --test tests/year-end-interview.test.mjs
```

每个模块独立放在 `skills/` 下的子目录里。请保持整个技能目录可独立安装。编辑年终采访的 `SKILL.md` 后，运行 `node tools/build.mjs` 重新生成纯文本指令。生成时会去掉技能发现元数据及原生脚本专用说明。测试使用临时档案和模拟模型响应，覆盖接口约定与存储行为，无需 API 密钥，也不会实际拨打电话。

</details>
