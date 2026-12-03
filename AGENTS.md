# AGENTS.md

Working notes for coding agents. 用户向的说明在 [README.md](./README.md)，不要在这里重复功能列表。

## 命令

包管理器是 **bun**（不要引入 npm/yarn 或 `package-lock.json`）。

```bash
bun install              # bun.lock 是唯一锁文件
bun run typecheck        # tsc --noEmit（不含 .vue）
bun run build            # -> dist/{main.js,manifest.json,styles.css}
bun run dev              # 监听构建
bun run dev:preview      # 起浏览器预览（见下），支持 --port
```

发布到本地 vault：

```bash
bun run build && cp dist/main.js dist/manifest.json dist/styles.css \
  "C:/Users/user/Documents/ObsidianWork/.obsidian/plugins/calendar-lite/"
```

`main.js` 改完 hot-reload 即可生效；**`styles.css` 只在启动时读一次，改了必须重载 Obsidian**。

## 发版

推 tag 即触发 `.github/workflows/release.yml`：`bun install --frozen-lockfile` → typecheck → build →
校验 `tag`/`manifest.json`/`package.json` 三处版本一致、`dist/` 三件产物齐全、无 `process.`、CJS 结尾 →
打出 `calendar-lite-<版本>.zip` 并连同三个文件发布 Release。

```bash
# 先把 manifest.json 与 package.json 的 version 改成 0.3.0
git tag 0.3.0 && git push origin 0.3.0
```

tag 名去掉可选的 `v` 前缀后必须与 `version` **逐字相等**，否则 CI 直接失败（目录安装链接也靠这个对齐）。
已发布的 tag 不要重打，改完发一个更大的版本号。

## 目录

```
src/main.ts        入口：视图注册、命令、设置页、data.json 读写（含节假日缓存）
src/view.ts        ItemView：挂载 Vue，把 vault/workspace 事件转发给 ui
src/App.vue        全部 UI：标题、月网格、日期格、月份选择器
src/store.ts       视图与组件之间的 reactive 桥
src/openNote.ts    打开笔记：优先复用已打开的标签页
src/dailyNotes.ts  Daily Notes 配置、路径推导、创建笔记、分词
src/lunar.ts       农历/节气/节日/干支（lunar-typescript，按日 memo）
src/holidays.ts    节假日：内置 HolidayUtil + 联网 + data.json 缓存
src/settings.ts    设置类型与默认值
src/settingsTab.ts 设置页
styles.css         全部样式；SFC 里不写 <style>
```

## 约定

- Vue 一律 `<script setup lang="ts">`，样式只放根目录 `styles.css`。
- 时间用 `window.moment`（Obsidian 注入），类型见 `src/env.d.ts`；不要 `import moment from "moment"`，那会把 moment 打进包体。
- 视图只管挂载与事件转发，业务逻辑放 `dailyNotes.ts` / `lunar.ts` / `holidays.ts`。
- 设置改动必须走 `plugin.saveSettings()`，它会把节假日缓存一起写进 `data.json`。
- `data.json` 是平铺的 settings + `holidays` 字段；新增设置项加进 `DEFAULT_SETTINGS`，老数据靠 `Object.assign` 兜底。

## 坑

1. **Obsidian 会抢 `<button>` 样式。** 官方规则 `button:not(.clickable-icon)`（特异性 0,1,1）高于单类选择器，曾把日期格变成灰卡片。所以日期格是 `<div role="button" tabindex="0">`；其余按钮靠 `.cl button { all: unset }` 重置，再用 `.cl .cl-xxx`（0,2,0）覆盖。新增按钮别只写单类选择器。
2. **Vite lib 模式不替换 `process.env.NODE_ENV`。** 必须保留 `vite.config.ts` 的 `define`，否则打包出 Vue 开发版、运行时 `process is not defined` 白屏。验证：`grep -c "process\." dist/main.js` 应为 0。
3. **产物必须是 CJS + default export。** `formats: ["cjs"]`、`output.exports: "default"`、`obsidian`/`electron` external；文件结尾应是 `module.exports=`。
4. **周序号别用 `moment.week()`。** 它按 locale 周起始算，跨年那行会跳成 1；`App.vue` 的 `weekNumber()` 按设置自己算，别改回去。
5. **节假日别在渲染路径上 await 网络。** 内置表只到 2027，联网数据来自 `holiday-cn`（`days[].date/name/isOffDay`），失败必须静默回落，404 退避一天。
6. **小字不要用假期名。** 春节假期连着 9 天，全写「春节」会把农历挤没；`dayMeta` 里只有 `!showLunar` 时才拿假期名兜底（且只在该段假期第一天），完整信息放进 `titleFor()` 的悬停提示。
7. **Daily Notes 的 `format` 可以带 `/`**（例如 `Calendar` + `YYYY/MM/YYYY-MM-DD`）。所以创建时要按**最终路径**逐层建父文件夹，判断"是不是日记"也不能只看 basename——`dateFromDailyNote()` 是拿 `folder` 前缀 + 剩余路径去 strict parse 的。只看 basename 会导致建文件和自动刷新都失效。
8. **日期格固定 44px**（数字 + 9px 农历 + 休/班角标 + 底部圆点），改字号要同步调 `styles.css` 的 `.cl-day`。

## 预览

`bun run dev:preview` 会生成 `.preview/`（已 gitignore）并起 Vite dev server（不自动开浏览器，地址会打印出来），HMR 直接改动 `src/` 与 `styles.css`。

它生成的内容包括：stub 掉的 `obsidian` 模块（含 mock vault、`internalPlugins` 的 daily-notes 配置）、`window.moment`、一组样例日记，以及**刻意保留的 `button:not(.clickable-icon)` 规则**——没有它测不出坑 1。mock 的 `vault.create()` 会像真实库一样，父文件夹不存在就抛错，所以能测出坑 7。

可用的 query：`?month=2026-10`、`?picker=1`、`?weeknum=1`、`?lunar=0`、`?holiday=0`、`?locale=en`（默认 zh-cn）、`?format=YYYY/MM/YYYY-MM-DD`（嵌套路径）、`?click=2026-12-05`（模拟点某一天，走创建/打开流程）。

截图自查：`chrome --headless=new --force-device-scale-factor=2 --window-size=330,430 --screenshot=out.png --virtual-time-budget=4000 <url>`。

## 提交

一个功能一个 commit；信息用英文，`feat:` / `fix:` / `refactor:` 前缀，正文用 `-` 列要点。改功能时同步升 `manifest.json` 与 `package.json` 的 `version`，不要改 `id`；`dist/` 不提交。
