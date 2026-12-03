# Calendar Lite

Obsidian 插件：右侧边栏的月历，点日期打开或创建当天的 Daily Note。

![Calendar Lite](docs/screenshot.png)

## 功能

- 月视图；点标题弹出月份选择器（年 / 月 / 今天）
- 日期下方显示农历：节日 > 节气 > 初一显示月名 > 农历日
- 法定节假日与调休：放假标红并带「休」角标，调休上班带「班」；假期名不占小字位置，
  悬停日期可看到完整信息（如 `2027-02-07 · 正月初二 · 春节 假期`）
- 每格底部的圆点表示当天笔记的词数（`wordsPerDot`，最多 5 个）
- 新建 / 删除 / 改名 / 编辑日记，或跨过午夜，「今天」标记与圆点自动刷新，不用重开面板
- 点击日期打开日记，不存在时按 Daily Notes 的文件夹与模板创建
- 已打开的日记直接切过去，不会重复开页；<kbd>Ctrl/Cmd</kbd> 点击才新开标签页，
  <kbd>Ctrl/Cmd</kbd>+<kbd>Alt</kbd> 分屏
- 今天有描边、当前笔记高亮，标题下显示干支与生肖，可选周序号列

## 安装

从 [Releases](https://github.com/canwdev/obsidian-calendar-lite/releases) 下载最新的
`calendar-lite-<版本>.zip`，解压到 `<vault>/.obsidian/plugins/calendar-lite/`，重启 Obsidian
后在设置 → 第三方插件里启用。目录里至少要有 `main.js`、`manifest.json`、`styles.css` 三个文件。

从源码构建：

```bash
bun install && bun run build
```

把 `dist/` 整个复制到 `<vault>/.obsidian/plugins/calendar-lite/`，然后在 Obsidian 设置里启用。

## 设置

| 项 | 说明 |
| --- | --- |
| Start week on | 每周起始日（跟随 locale 或指定周几） |
| Words per dot | 每个圆点代表的词数，0 = 不显示圆点 |
| Confirm before creating a new note | 创建日记前确认 |
| Show week numbers | 左侧周序号列 |
| Show lunar calendar | 农历 / 节气 / 节日小字 |
| Show holidays | 节假日与调休标记 |
| Fetch holidays online | 联网获取并缓存节假日 |
| Clear holiday cache | 清空已缓存的节假日 |

## 节假日数据

内置数据来自 `lunar-typescript` 的 `HolidayUtil`，离线可用，覆盖到 2027 年。

开启「Fetch holidays online」后按需从 [holiday-cn](https://github.com/NateScarlet/holiday-cn) 拉取当前可见年份（国务院公告发布后即有），并持久化到插件的 `data.json`：缓存 7 天，往年不重复请求；请求失败或离线时静默回落到内置数据，404（公告未发布）等一天再试。

## 开发

命令、目录结构和踩过的坑见 [AGENTS.md](./AGENTS.md)。

## 许可

MIT，见 [LICENSE](./LICENSE)。
