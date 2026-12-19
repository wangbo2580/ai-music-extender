# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-16 · 站主截图提供的策略参考，非立即改价或重建指令：首页聚焦音乐延长，区分保留旋律人声的原曲延长与按风格自然续写，指定位置和目标时长，免注册、多版本对比试听后再付费。基础编辑免费，单曲高级编辑、续写包建议分别测试7.99、9.99美元，复购验证后再考虑12.99美元月订阅。有流量和付费后再扩展缩短、循环、编辑、混音和重混。 — owner's words: "这是我对这个站需求和打法的一些看法，你可以参考" (from dijiang:turn_9423c8509c554cb0bec1)

## Never do
_(none yet)_

## Product decisions
- 2026-12-19 · Sales and Google sign-in are live (owner switched them on 2026-12-19); the earlier "launch free first, keep paid tiers unavailable" decision is superseded — checkout links, sign-in and paid tiers stay. — why: O4/O6 recorded Met; production /api/pay/status answers keysBound:true, ready:true, mode:"live" with project prj_989b7fe3-b9d and both product ids; domain aimusicextender.tools bound to production. (from run_828a7ee5-f68)
- 2026-12-16 · Launch free first: no sign-in, checkout links or paywalls; keep paid tiers unavailable until the platform switches on sales. — why: owner-accounts.md explicitly defers Google sign-in and payments and lib/site-config.json records freeFirstLaunch.reason=no_domain. (from run_1dff2265-b1e)

## Open issues
_(none yet)_

## Lessons
- 2026-12-16 · 设计契约检查器按英文组件关键词匹配正文，components 说明必须包含字面 "primary button"、"secondary button"、"upload area"、"input"、"select"、"slider"。 — why: 两次仅写中文组件说明被退回，写回英文组件名后通过。 (from run_5cd1e27c-791-design)
