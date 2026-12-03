# dsh-bloom-mobile-off

在**手机**上自动关掉 [dsh-bloom-theme](https://github.com/webkubor/dsh-bloom-theme) 皮肤，桌面端保持原样。

> A tiny DeepSeek Harness plugin that turns `dsh-bloom-theme` off **on phones only**.
> Bloom's glass rules out-specificity the host's mobile sidebar drawer, leaving it
> transparent and untappable. Instead of fighting the cascade (or patching Bloom,
> which gets wiped by auto-update), this plugin simply removes Bloom's DOM markers
> and stylesheets when the client is a phone. Desktop is untouched.

## 为什么需要它

DSH 窄屏（<768px）的左侧栏是 `position:absolute` 的抽屉浮层，靠**不透明底色**跟聊天区分层。

Bloom 的玻璃/材质规则按 `html body[data-bloom-variant] ...` 作用域生成，特异性比宿主高，于是手机端：

- 抽屉的 `position` 被改成 `relative`，退回 0px 宽的 grid 列；
- 底色被清成 `transparent`，只剩 `::before` 的半透明玻璃；
- 结果：聊天正文透过玻璃和列表文字叠在一起（看不清），整块玻璃层还干扰触控（点不动、滑不动）。

改 Bloom 自己的 `lib/client.js` 能修，但插件一升级就被覆盖（0.30.1 → 0.30.4 实测发生过一次）。
所以这里不碰 Bloom，改成「手机上直接让它不成立」。

## 它做什么

浏览器半侧（`client.js`），只在判定为手机时：

1. 摘掉 `body`/`html` 上的 `data-bloom-*`（Bloom 那批规则全部失配）；
2. 移掉 `<style data-plugin-css="dsh-bloom-theme/*">` 样式表；
3. 藏掉 Bloom 自己渲染的切换器 / 装饰层（`[id^="dsh-bloom"]`、`[data-bloom-slot]`）；
4. `MutationObserver` 盯着，Bloom 若把标记/样式写回来就再摘一次。

判定规则（`isMobile()`）：

- UA 命中 `android / iphone / ipod / ipad / harmonyos` → 手机；
- iPadOS 13+ 的「请求桌面网站」（UA 是 Macintosh）+ 多点触控 → 手机；
- 兜底：有触点 + `(pointer: coarse)` + 宽度 ≤767px → 手机。

桌面端 `isMobile()` 为 false，`apply()` 直接 return，零副作用。

宿主侧（`host.js`）只提供一个空 `apply`，作用是把包接入 cordis 启动图。

## 安装

本插件是纯客户端特效守卫，不注册工具、不占端口。安装分三步：

1. 克隆到任意目录：

   ```bash
   git clone https://github.com/robinwlive/dsh-bloom-mobile-off.git ~/myProject/dsh-bloom-mobile-off
   ```

2. 在你使用的 profile（默认 `~/.dsh/profiles/desktop/package.json`）里加两处：

   ```json
   {
     "dependencies": {
       "dsh-bloom-mobile-off": "link:/绝对路径/到/dsh-bloom-mobile-off"
     },
     "dsh": {
       "profile": {
         "bundles": ["dsh-bloom-mobile-off"]
       }
     }
   }
   ```

   并在同一 profile 的 `node_modules` 里放一个软链：

   ```bash
   ln -sfn /绝对路径/到/dsh-bloom-mobile-off ~/.dsh/profiles/desktop/node_modules/dsh-bloom-mobile-off
   ```

3. **完全退出并重开** DeepSeek Harness（boot graph 在启动时构建，热改不生效），然后手机刷新页面。

不需要改 `cordis.patch.yml`：`dsh.bundle.patch` 指向的 insert 会自动并入启动图。

## 卸载

删掉上面第 2 步的三处（`dependencies` 一行、`bundles` 一项、`node_modules` 软链），重开 App。

## 想在某台手机上放行 Bloom

浏览器控制台执行后刷新：

```js
localStorage.setItem('dsh-bloom-mobile-off', '0')  // 放行
localStorage.removeItem('dsh-bloom-mobile-off')    // 恢复默认（手机上继续关闭）
```

## 已知边界

- 只处理 DOM 层。Bloom 通过 `theme.overrideTokens()` 注册的配色 token 不会撤销，所以手机上仍可能看到 Bloom 的强调色（不影响布局和点击）。
- 判定在页面加载时做一次；桌面浏览器把窗口拖到 <768px 不会触发（那是桌面，Bloom 正常）。
- 只在 DSH Desktop `0.2.3-alpha.2` + `dsh-bloom-theme` `0.30.1`/`0.30.4` 上验证过；宿主若改了 drawer 断点或 Bloom 改了标记命名，判定条件可能要跟着调。

## 相关上游 issue

- [webkubor/dsh-bloom-theme#161](https://github.com/webkubor/dsh-bloom-theme/issues/161) — 手机端抽屉丢失 absolute 定位与不透明底色（本插件规避的就是这个问题）。

## 许可证

MIT

## 备选：不装插件，直接给已安装的 Bloom 打补丁

如果你更想保留 Bloom 本身、只修抽屉模式，可以用仓库里的补丁脚本（幂等，改完会自动备份并做语法检查）：

```bash
node scripts/patch-bloom-drawer-exception.mjs
# 或指定别的 profile：
node scripts/patch-bloom-drawer-exception.mjs ~/.dsh/profiles/xxx/node_modules/dsh-bloom-theme
```

它做的事和插件里的 `src/client.ts` 等价，但只加一段 `[data-sidebar-drawer]` 作用域的 CSS，桌面端不受影响。Bloom 每次升级会整包覆盖，升级后重跑一次即可。
