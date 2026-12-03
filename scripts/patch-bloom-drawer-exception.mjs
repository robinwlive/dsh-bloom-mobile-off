#!/usr/bin/env node
/**
 * 给已安装的 dsh-bloom-theme 打「手机端抽屉豁免」补丁（幂等）。
 *
 * 背景：宿主在 <768px 时把侧栏渲染成 drawer（absolute + 不透明底 + z-index:71，
 * 遮罩 z-index:70）。Bloom 的玻璃规则会把它改回 relative、清空底色，并把
 * z-index 压到 0，于是整块侧栏落在遮罩下面 —— 看不清、点不动、滑不动。
 * 这段 CSS 只作用于 [data-sidebar-drawer]，桌面宽屏不命中。
 *
 * 用法：
 *   node patch-bloom-drawer-exception.mjs
 *   node patch-bloom-drawer-exception.mjs /path/to/node_modules/dsh-bloom-theme
 *
 * 插件升级会整包覆盖，届时重跑一次即可。
 */
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { homedir } from 'node:os'

const dir = process.argv[2] ?? join(homedir(), '.dsh/profiles/desktop/node_modules/dsh-bloom-theme')
const clientPath = join(dir, 'lib/client.js')
const pkgPath = join(dir, 'package.json')

if (!existsSync(clientPath)) {
  console.error(`找不到 ${clientPath} —— 先确认插件装在这个 profile 里`)
  process.exit(1)
}

const version = JSON.parse(readFileSync(pkgPath, 'utf8')).version
let src = readFileSync(clientPath, 'utf8')

const CSS = `
html body[data-bloom-variant] [class*="_frame"][data-sidebar-drawer] [class*="_sidebarCol"] {
  position: absolute;
  inset: 0 auto 0 0;
  grid-area: auto;
  z-index: 71;
  background-color: var(--dsw-specific-sidebar-fill, #14171a);
  background-image: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow: 1px 0 0 rgba(255, 255, 255, 0.08), 8px 0 32px -10px rgba(0, 0, 0, 0.45);
  transition: transform var(--ds-transition-duration-slow, 220ms) var(--ds-ease-in-out, ease);
}

html body[data-bloom-variant] [class*="_frame"][data-sidebar-drawer] [class*="_sidebarCol"]::before {
  content: none;
  background: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}
`

const DECL = `  // 手机端（<768px 抽屉模式）豁免：宿主 drawer 靠 absolute + 不透明底色 + z-index:71
  // 把侧栏从聊天层里分出来；Bloom 的玻璃规则（liquid / adaptive / SURFACES_CSS）会把它改成
  // relative、清空底色，并把 z-index 压到 0，于是整块侧栏落在 .drawerMask（z-index:70）下面，
  // 点击和滑动都被遮罩吃掉。这段只在 data-sidebar-drawer 时命中，桌面宽屏不受影响。
  // 注意：必须拼在 SURFACES_CSS 之后（见下方 injectCSS），否则同特异性按源序会被它压掉。
  var DRAWER_EXCEPTION_CSS = ${JSON.stringify(CSS)};
`

const ANCHOR = '  function installSkin() {'
const OLD_INJECT = '      injectCSS(ADAPTIVE_CSS + SURFACES_CSS, "adaptive.css");'
const NEW_INJECT = '      injectCSS(ADAPTIVE_CSS + SURFACES_CSS + DRAWER_EXCEPTION_CSS, "adaptive.css");'

if (src.includes('var DRAWER_EXCEPTION_CSS') && src.includes(NEW_INJECT)) {
  console.log(`已经是打好补丁的状态（dsh-bloom-theme@${version}），无需重复操作。`)
  process.exit(0)
}

if (!src.includes(ANCHOR) || !src.includes(OLD_INJECT)) {
  console.error(
    `dsh-bloom-theme@${version} 的内联结构变了，脚本找不到插入点。\n` +
      `请到 https://github.com/webkubor/dsh-bloom-theme/issues/161 反馈，或手动打补丁。`,
  )
  process.exit(2)
}

const backup = `${clientPath}.orig-${version}`
if (!existsSync(backup)) {
  copyFileSync(clientPath, backup)
  console.log(`已备份原文件 → ${backup}`)
}

src = src.replace(ANCHOR, DECL + ANCHOR)
src = src.replace(OLD_INJECT, NEW_INJECT)
writeFileSync(clientPath, src)

try {
  execFileSync(process.execPath, ['--check', clientPath], { stdio: 'pipe' })
} catch (error) {
  console.error('打补丁后语法检查失败，正在回滚：', error.message)
  copyFileSync(backup, clientPath)
  process.exit(3)
}

console.log(`已打补丁：dsh-bloom-theme@${version} → 抽屉模式恢复 absolute + 不透明底 + z-index:71`)
console.log('接下来：⌘Q 完全退出 DSH Desktop 再打开，然后手机上刷新页面。')
