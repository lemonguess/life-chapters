# 名人传 · Life Chapters

[English](README.md) · 简体中文

**聊聊这一年，写下一篇像自己说话的文章。**《名人传》是一组用对话回顾人生的技能。首个模块从一场访谈、几段笔记或一篇初稿出发，为你想写给的那个人完成年终总结。

| 模块 | 当前状态 |
| --- | --- |
| [年终采访](skills/year-end-interview/SKILL.md) | 已提供，支持文字和具备语音能力的宿主。技能标识沿用 `year-end-interview`。 |
| 跨阶段的人生回顾 | 未来方向，希望能串起不同人生阶段、人与人的关系和看法的变化。 |
| 个人规划 | 未来方向，希望能陪你梳理选择、想清接下来要做的事。 |

目前只有年终采访可以使用。采访里的来年期待属于年度回顾的一部分。长期的人生回顾和规划仍是项目愿景。

## 开始对话

可以直接说“我要写一篇年终总结”或“I want to write a year-end reflection.”，也可以点名 `year-end-interview`。手边已有材料就贴上来，说说打算写给谁。想先看稿时，随时可以要求交稿。

- 采访先从日常生活了解这一年的全貌，再走近一两件具体的事。每次只问一件事，同一条线聊不下去就换个方向，尊重你跳过的话题。
- 完整访谈会聊学习、思考和进步。收尾时了解来年期待，确认读者与口吻，已经说过的就跳过。你可以限定问题数量，也可以提前结束。
- 文章默认采用总分总结构，开头点出主线，中间分主题展开，结尾回扣开头或落在你说过的愿望上。结构独立于文风。可以写给自己、写成信、公开人物特稿、工作述职或其他体裁，也可以另行指定结构。
- **语言**优先听你的明确要求。采访和写作可以分别选语言，聊到一半也能切换。没有指定时自然跟随你实际说话的语言。缺少语言线索才默认用英语。一句引文或贴来的范文不会单独触发切换。

## 选择接入方式

| 宿主 | 如何接入 |
| --- | --- |
| Agent Skills | 将整个[技能目录](skills/year-end-interview/)复制到宿主的技能搜索路径，保留目录名和子目录。Codex 可放在 `~/.codex/skills/year-end-interview/`，Claude Code 可放在 `~/.claude/skills/year-end-interview/`。重新加载技能列表。 |
| 普通聊天或多轮模型 | 将[纯文本指令](dist/year-end-interview.txt)设为系统指令，把讲述者的原话单独传入并保留上下文。没有存储时可以请它整理一段简短的续聊说明，带到新会话。 |
| 语音与文字双通道 | 同一份纯文本指令配合可选的 [call 适配器](examples/call.mjs)。宿主提供转写、发言结束判断、模型调用、文字展示和语音播放。 |

基本采访只需要对话。随附的记忆模块、适配器和开发检查使用 Node.js 18 及以上版本的内置模块。仓库不附带模型凭据、电话服务或托管存储。

## 接入通话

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

## 授权后接续采访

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

## 验证与扩展

```sh
node tools/build.mjs --check
node --test tests/year-end-interview.test.mjs
```

每个模块独立放在 `skills/` 下的子目录里。请保持整个技能目录可独立安装。编辑年终采访的 `SKILL.md` 后，运行 `node tools/build.mjs` 重新生成纯文本指令。生成时会去掉技能发现元数据及原生脚本专用说明。测试使用临时档案和模拟模型响应，覆盖接口约定与存储行为，无需 API 密钥，也不会实际拨打电话。
