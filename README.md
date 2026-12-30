# 竞赛探索家 · GitHub Pages 版

目标仓库为 `zzb09051011-coder/dreams-set-sail`。本目录就是仓库根目录，站点使用相对路径，预期地址为 https://zzb09051011-coder.github.io/dreams-set-sail/ 。无需安装依赖，使用 Node.js >=22.16，Git 清单检查需 Git。

## 本地检查与预览

在仓库根目录运行以下命令。第一条检查 Git 暂存区与工作树，适用于已有完整暂存清单的仓库或干净检出。

```sh
node audit.js
node --test test.js
node build.js --refresh
node audit.js --dist
node preview.js
```

打开 http://127.0.0.1:4173/dreams-set-sail/ ，按 Ctrl+C 停止。若已有 dist，可直接执行最后一条。离线使用 `node build.js` 会覆盖本地 dist，只构建基础目录并标注未联网。直接打开 HTML 无法正常加载模块和 JSON。测试使用模拟响应和独立临时目录，不依赖外网。

## 采集与更新

基础目录 catalog.json 由内置赛事条目、公开公告链接、赛道与规则整理而来。322 项记录属于初始资料，未逐项在线复核。费用、资格、时间及往届推算仅供参考。按主办方最新原文报名。

| 公开输入 | 构建时读取内容 |
| --- | --- |
| [牛客竞赛](https://ac.nowcoder.com/acm/contest/vip-index) | 列表首页主办方为 nowcoder.com、日期完整的赛事。按编号去重，提取报名和比赛起止时间，含近期已结束场次 |
| [全国大学生数学建模竞赛](https://www.mcm.edu.cn/) | 首页最多 10 条匹配的站内动态标题和链接 |
| [中国大学生计算机设计大赛](https://jsjds.blcu.edu.cn/) | 首页焦点栏匹配的站内公告标题和链接，最多 10 条 |
| [中国好创意](https://www.cdec.org.cn/) | 专项赛及明确截稿时间，按详情地址匹配或新增 |
| [Codeforces](https://codeforces.com/api/contest.list?gym=false) | 即将开始的比赛，按编号去重 |
| [西北农林科技大学](https://xkjszx.nwafu.edu.cn/sstz/) | 高校参赛通知，匹配到唯一赛事的进入相关公告，其他进入同步记录待核对，不提取校内截止日 |
| [AtCoder](https://atcoder.jp/contests/) | 未来 ABC、ARC、AGC、AHC 比赛时段，换算北京时间 |

公告仅更新详情，比赛时段不作为报名时间。每轮从基础目录、七组赛程及公告和下列独立官网构建。Actions 使用 node build.js --refresh --previous-public，仅读取目标站点上次公开的 events.json。部分来源失败时尝试保留七天内可重新校验的上次成功记录，标明失败和旧数据时间。无可用旧记录时只使用基础目录和成功来源。全部失败时停止发布，线上继续显示旧版，失败原因见 Actions 日志。页面可见时约每分钟检查新快照，切回页面也会检查。表单编辑期间暂缓切换，没有前端手动采集或进度条。

“同步记录”和 Actions 日志会区分网络超时、域名解析、证书问题、HTTP 状态、访问限制与未匹配到条目。短暂网络错误或部分服务器错误等待 3 秒重试一次。数学建模主页返回 404、410、明确跳往官方首页或没有匹配条目时，可尝试一次[同站中文首页](https://www.mcm.edu.cn/index_cn.html)。每个来源最多请求两次。遇到明确的认证要求、限流、验证页或证书错误即停止。备用首页与主站共用域名，无法解决全站不可达。

## 官网链接归档与更名

**访客**在「收录赛事」填写公开 HTTPS 官网，点「识别信息」。有相同网址时先打开已收录条目。手动核对名称、主办单位、届次、报名时间、地区和标签后保存。网址识别会向该网址发起一次不带凭据的请求，目标网站能看到访问请求和浏览器来源。仅支持允许跨站读取的 UTF-8 网页或文本，无代理和登录。也可将公开标题和正文粘贴到展开框，本机解析，不请求官网、不保存原文。编辑原记录可采用新名称并保留编号、旧名和收藏。自录条目只在当前浏览器保存，不会定时访问访客输入的网址。不要粘贴个人信息、口令、登录链接或含私密参数的网址。

**站点维护者**在 official.json 数组中加入一个经过审核、允许公开读取的独立赛事 HTTPS 网址字符串，即可纳入下轮定时构建。选择长期稳定的单项赛事页，不使用新闻聚合页、登录入口、短链、私有地址或带追踪参数的链接。这个文件会公开，不能导入访客记录。当前清单限定每个域名一个地址、最多 12 项。只读指定页面，不跟随重定向，也不递归抓取。运行 node build.js --refresh 核对识别报告和 dist/events.json 后再决定是否发布。

- 目前核对数学建模和计算机设计大赛（复用公告页请求）、全国大学生广告艺术大赛、集创赛、五一数学建模竞赛和[全国大学生英语竞赛](https://neccs.saikr.com/)。英语竞赛主办方参照[中南大学通知](https://gra.csu.edu.cn/info/1038/41081.htm)，各校时间可能不同。
- 已有赛事按官网匹配。共用官网、网址迁移时用含 id 和 url 的对象明确指定原编号。新网址默认生成稳定编号，换地址时保留原编号。可选 aliases 是核实过的别名，organizer 是核实过的主办方。参考文件中的现成条目。全站只从已审核清单读取，不接受匿名写入。
- 2024 年[全国高校竞赛目录](https://statics.scnu.edu.cn/pics/xsb/2025/0103/1735893141731811.pdf)的 1 至 84 号各有一个基础条目。第 84 项仅对应码蹄杯职业院校赛道。目录年份与当届比赛年份不同。
- [文化旅游与会展竞赛](https://jwc.xiyi.edu.cn/info/1079/4825.htm)和[税收风险管控案例大赛](https://xkjszx.nwafu.edu.cn/sstz/352d2a848e144e6eb0cca84c23060190.htm)的官网依赖脚本。配置中 evidence 为 true 的任务只核对高校通知中是否仍有对应名称和入口，无法发现任意换站或读取实时赛程。另一路高校通知用于发现新线索。新官网经核实后，保留 id，将 url 换成可直接识别的官网并去掉 evidence，用 noticeUrl 指定审核过的新公告。跨域跳转不自动采信。依赖脚本的官网直接在基础目录更新，重新审核摘要和入口。
- 标题和地区充分明确才新增，报名时间必须有明确字段和完整日期。不会把考试、赛程、投稿时间当作报名时间。已审核日期不覆盖，冲突会标记。多个报名窗口、动态网页、图片、PDF 或改版页面可能无法识别。
- 明确的更名声明、标题与独立名称同时印证且保留关键名称、或已审核别名可触发同编号更名。新旧名均可搜索。仅标题突变或与别的赛事冲突时报告待核对。历史名称依赖上次公开快照和配置，重要旧名应写入 aliases。保留旧快照不超过七天，失败不会延长有效期。基础目录只读，新增赛事由清单和每次构建生成，并未回写仓库。

## Pages 设置

仓库的 Settings → Pages → Source 需选择 GitHub Actions，工作流放在默认分支。定时表达式 `0 0,4,12 * * *` 按 UTC 00:00、04:00、12:00 触发，即北京时间每天 08:00、12:00、20:00。可在 Actions 通过 Run workflow 从默认分支手动运行（`workflow_dispatch`）。不设 push 触发。任务仅在目标仓库默认分支执行。使用 Ubuntu 24.04 预装 Node，低于要求时停止。构建只读仓库，部署任务单独获得 Pages 和 OIDC 权限，仅发布 dist。

[GitHub 定时任务说明](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) 提醒整点可能排队、延迟甚至漏跑，公开仓库连续 60 天无活动时计划任务会自动停用。可检查 Actions 状态，必要时重新启用并手动补跑。08:00 不保证发布完成。参见 [Pages 工作流说明](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。

## 功能与隐私

浏览、搜索、按地区与学科筛选、详情、资料、对比、规划、日历和排行在浏览器运行。地区可从首页切换。移除本机分级，保留全国目录等筛选。可在本机新建、编辑、删除个人赛事并填写官网，无法添加后台采集源。无共享编辑、即时全网检索、登录、共享数据库、文档解析或代报名。星标可在文件夹记录报名，计划可记录进度。

自建赛事、收藏、进度和布局偏好仅写入当前浏览器的 localStorage，为保留同源旧站的收藏，沿用存储键前缀 `competition-explorer:v1:`。记录不跨设备同步。清除站点数据会丢失记录。存储禁用时仍可浏览。共用浏览器或同源其他页面可能读取这些信息，请勿记录敏感内容。打开外链会访问主办方网站。

## 公开文件清单

仅允许以下 30 个仓库文件，清单同步维护在 audit.js 和 .gitignore。请勿加入父目录、本机数据、个人记录、密钥、日志或构建产物。修改基础目录后应人工检查字段、文字及链接，再更新 audit.js 中以 LF 换行计算的 SHA-256。自动扫描不能替代人工审查。

```text
.gitignore
.gitattributes
.github/workflows/pages.yml
README.md
package.json
catalog.json
official.json
build.js
audit.js
refresh.js
preview.js
test.js
web/index.html
web/style.css
web/suite.css
web/planner.css
web/app.js
web/advisor.js
web/model.js
web/awards.js
web/local.js
web/notice.js
web/intake.js
web/planner.js
web/progress.js
web/resources.js
web/icons.svg
web/logo.svg
web/trophy.png
web/lucide-LICENSE.txt
```

站点共 19 个文件，包含上述 web/ 中的 18 个文件（直接放在站点根目录）及构建生成的 events.json。后者仅含公开赛事 events 和来源统计 report。图标许可随站点提供。
