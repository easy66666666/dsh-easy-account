// 独立登录页（服务端渲染的静态 HTML，不依赖 SPA）。
// 表单 POST 到 /dsh-easy-account/api/login，成功后跳回 next（服务端已校验为站内路径）。
export function LoginPageHtml(next) {
  const nextAttr = String(next || '/').replace(/"/g, '&quot;')
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>登录 · Easy</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%234f7cff'/%3E%3Ctext x='16' y='22' font-size='18' font-family='Arial' font-weight='bold' fill='white' text-anchor='middle'%3EE%3C/text%3E%3C/svg%3E">
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; margin: 0; }
  body {
    min-height: 100vh; display: flex; align-items: center; justify-content: center;
    font-family: -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    background: radial-gradient(1200px 600px at 50% -10%, #1d2b53 0%, #0d1220 55%, #090c16 100%);
    color: #e6eaf2;
  }
  .card {
    width: 360px; padding: 40px 36px 32px; border-radius: 16px;
    background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.09);
    backdrop-filter: blur(12px); box-shadow: 0 24px 64px rgba(0,0,0,.45);
  }
  .brand { display: flex; align-items: center; gap: 12px; margin-bottom: 28px; }
  .mark {
    width: 40px; height: 40px; border-radius: 10px; background: linear-gradient(135deg,#4f7cff,#6ea0ff);
    color: #fff; font-size: 22px; font-weight: 700; display: flex; align-items: center; justify-content: center;
  }
  .brand h1 { font-size: 20px; font-weight: 600; letter-spacing: .5px; }
  label { display: block; font-size: 13px; color: #9aa6bd; margin: 16px 0 6px; }
  input {
    width: 100%; padding: 11px 12px; font-size: 14px; color: #e6eaf2; border-radius: 8px;
    border: 1px solid rgba(255,255,255,.14); background: rgba(0,0,0,.28); outline: none;
  }
  input:focus { border-color: #4f7cff; }
  button {
    width: 100%; margin-top: 26px; padding: 12px; font-size: 15px; font-weight: 600;
    color: #fff; background: linear-gradient(135deg,#4f7cff,#3c62d8); border: 0; border-radius: 8px; cursor: pointer;
  }
  button:disabled { opacity: .55; cursor: default; }
  .error { min-height: 20px; margin-top: 14px; font-size: 13px; color: #ff7b7b; text-align: center; }
</style>
</head>
<body>
  <form class="card" id="f" autocomplete="on">
    <div class="brand"><div class="mark">E</div><h1>Easy</h1></div>
    <label for="u">用户名</label>
    <input id="u" name="username" autocomplete="username" required autofocus>
    <label for="p">密码</label>
    <input id="p" name="password" type="password" autocomplete="current-password" required>
    <button id="b" type="submit">登 录</button>
    <div class="error" id="e"></div>
  </form>
<script>
(function () {
  var next = ${JSON.stringify(nextAttr)}
  var f = document.getElementById('f'), b = document.getElementById('b'), e = document.getElementById('e')
  f.addEventListener('submit', function (ev) {
    ev.preventDefault()
    b.disabled = true; e.textContent = ''
    fetch('/dsh-easy-account/api/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: f.username.value, password: f.password.value }),
    }).then(function (r) {
      return r.json().then(function (d) { return { ok: r.ok, d: d } })
    }).then(function (res) {
      if (!res.ok) throw new Error(res.d && res.d.error || ('登录失败（' + res.status + '）'))
      location.href = next
    }).catch(function (err) {
      e.textContent = err.message || '登录失败'
      b.disabled = false
    })
  })
})()
</script>
</body>
</html>
`
}
