// dsh-easy-account 客户端 bundle 构建脚本：把 lib/client-src/<件>.js（每份恰好一个
// window.__ModuleLoader__.load 工厂）合并成单一 lib/client.js。合并只做两件事：
//   1. 顶层作用域隔离——各件工厂体原样包进 IIFE（件与件之间零共享标识符）；
//   2. 顺序装配——合并后的 apply 按 FEATURE_ORDER 依次调各件 apply，单件失败
//      记日志继续（单个件失败不影响其余件运行）。
// 不改写任何件代码；件源码要改请改 lib/client-src/ 下对应文件后重新构建。
// 用法：node scripts/build-client.cjs
const fs = require('fs')
const path = require('path')

// 装配顺序：先承载壳（设置中心、账户菜单），再执法与管理件，最后消费型挂件。
// 槽位是声明式的，顺序不构成硬依赖，此序只为贴近 profile 里的观感。
const ORDER = [
  'settings', 'shell-menu', 'rbac', 'workspace', 'workspace-files',
  'ws-viewer', 'admin-lock', 'always-allow', 'remote-machines',
]

const SRC_DIR = path.join(__dirname, '..', 'lib', 'client-src')
const OUT_FILE = path.join(__dirname, '..', 'lib', 'client.js')
const HEAD = 'factory: require => {'
const TAIL = 'return module.exports'

const parts = []
for (const name of ORDER) {
  const src = fs.readFileSync(path.join(SRC_DIR, `${name}.js`), 'utf8')
  if ((src.match(/window\.__ModuleLoader__\.load/g) || []).length !== 1) {
    throw new Error(`${name}: 期望恰好 1 个 __ModuleLoader__.load，拼装脚本不适用`)
  }
  const hi = src.indexOf(HEAD)
  if (hi < 0) throw new Error(`${name}: 找不到工厂头部 ${JSON.stringify(HEAD)}`)
  const body = src.slice(hi + HEAD.length)
  const ti = body.lastIndexOf(TAIL)
  if (ti < 0) throw new Error(`${name}: 找不到工厂尾部 ${JSON.stringify(TAIL)}`)
  const rest = body.slice(ti + TAIL.length)
  if (!/^\s*\},?\s*\}\)?\s*$/.test(rest)) {
    throw new Error(`${name}: 工厂尾部形状异常：${JSON.stringify(rest.slice(0, 60))}`)
  }
  parts.push({ name, inner: body.slice(0, ti + TAIL.length) })
}

const chunks = []
chunks.push(`// dsh-easy-account 客户端合并 bundle ——【生成物，勿手改】
// 构建：node scripts/build-client.cjs
// 来源：lib/client-src/<件>.js。
// 合并 = IIFE 顶层隔离 + 顺序装配；件代码零改写，件间协作照旧只走宿主槽位。
window.__ModuleLoader__.load({
  // 浏览器模块身份 = package.json 的 name（官方 dsh-client-modules 按包名解析），
  // 不是 cordis 插件 id；否则报 loaded without registering "<包名>" via __ModuleLoader__.load。
  id: \`@easy66666666/dsh-easy-account\`,
  factory: require => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: \`Module\` })
    const FEATURE_ORDER = []
    const FEATURE_MODS = []
    function __feat(name, fn) {
      try {
        FEATURE_ORDER.push(name)
        FEATURE_MODS.push(fn(require))
      } catch (e) {
        console.error(\`[dsh-easy-account] 客户端件「\${name}」装载失败（其余件继续）\`, e)
      }
    }
`)
for (const { name, inner } of parts) {
  chunks.push(`    // ======== 件：${name}（以下工厂体原样来自 lib/client-src/${name}.js）========\n`)
  chunks.push(`    __feat(\`${name}\`, function (require) {\n${inner}\n    })\n\n`)
}
chunks.push(`    // ======== 装配器 ========
    const injects = []
    for (const m of FEATURE_MODS) {
      for (const dep of (m && m.inject) || []) if (!injects.includes(dep)) injects.push(dep)
    }
    exports.inject = injects
    exports.apply = ctx => {
      const failed = []
      for (let i = 0; i < FEATURE_MODS.length; i++) {
        const m = FEATURE_MODS[i]
        try {
          if (m && typeof m.apply === \`function\`) m.apply(ctx)
        } catch (e) {
          failed.push(FEATURE_ORDER[i])
          console.error(\`[dsh-easy-account] 客户端件「\${FEATURE_ORDER[i]}」挂载失败（其余件继续）\`, e)
        }
      }
      if (failed.length) console.error(\`[dsh-easy-account] 客户端件挂载失败清单：\${failed.join(', ')}\`)
    }
    return module.exports
  },
})
`)
fs.writeFileSync(OUT_FILE, chunks.join(''))
console.log(`已生成 ${path.relative(process.cwd(), OUT_FILE)}：${parts.length} 件 ` +
  `(${parts.map(p => p.name).join(', ')})，${fs.readFileSync(OUT_FILE, 'utf8').split('\n').length} 行`)
