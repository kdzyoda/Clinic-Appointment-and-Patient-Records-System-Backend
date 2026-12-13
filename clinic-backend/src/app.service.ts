import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getStatusPage(): string {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>CliniQ | Backend API</title>
<style>
:root{color-scheme:dark;--bg:#0b1423;--panel:#142238;--line:#2b3d53;--ink:#edf4fb;--muted:#a6b7ca;--green:#6ee7ad}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 15% 0%,#172d44 0,transparent 55%),var(--bg);color:var(--ink);font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;min-height:100vh;display:grid;place-items:center;padding:32px 18px}
main{width:min(100%,820px);background:#101d30;border:1px solid var(--line);border-radius:22px;padding:clamp(22px,5vw,42px);box-shadow:0 22px 70px #0005}
header{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;padding-bottom:24px;border-bottom:1px solid var(--line)}.brand{display:flex;align-items:center;gap:12px;font-size:26px;font-weight:750;letter-spacing:-1px}.mark{width:38px;height:38px;border:1px solid #4c8b87;background:#143a40;border-radius:11px;display:grid;place-items:center;color:var(--green);font-size:25px;font-weight:600}.badge{color:var(--green);background:#123c35;border:1px solid #2e7058;border-radius:999px;padding:5px 12px;font-size:12px;font-weight:650}.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--green);margin-right:7px}
.eyebrow{color:var(--green);font-size:12px;letter-spacing:2px;text-transform:uppercase;font-weight:650;margin:26px 0 8px}h1{font-size:clamp(24px,4.5vw,38px);line-height:1.18;letter-spacing:-.8px;margin:0 0 12px;max-width:650px}p{color:var(--muted);margin:0 0 20px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:26px 0}.tile{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px 16px}.label{display:block;color:var(--muted);font-size:12px;margin-bottom:4px}.value{font-weight:650;overflow-wrap:anywhere}.notice{border-left:3px solid var(--green);background:var(--panel);padding:14px 17px;border-radius:0 10px 10px 0}.notice strong{display:block;margin-bottom:3px}.notice p{margin:0;font-size:13px}footer{border-top:1px solid var(--line);margin-top:28px;padding-top:18px;color:var(--muted);font-size:12px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}@media(max-width:420px){.grid{grid-template-columns:1fr}}
</style>
</head>
<body>
<main>
<header><div class="brand"><span class="mark" aria-hidden="true">+</span>CliniQ</div><span class="badge"><span class="dot" aria-hidden="true"></span>API reachable</span></header>
<p class="eyebrow">Backend service &middot; Academic project</p>
<h1>Clinic Appointment and Patient Records API</h1>
<p>Centralized backend for clinic scheduling, clinical records, prescription documents and administrative reporting.</p>
<section class="grid" aria-label="Service architecture">
<div class="tile"><span class="label">Framework</span><span class="value">NestJS</span></div>
<div class="tile"><span class="label">Database technology</span><span class="value">PostgreSQL</span></div>
<div class="tile"><span class="label">System architecture</span><span class="value">Multi-tier</span></div>
<div class="tile"><span class="label">Access control</span><span class="value">Role-based (RBAC)</span></div>
<div class="tile"><span class="label">API design</span><span class="value">RESTful API</span></div>
<div class="tile"><span class="label">Staff roles</span><span class="value">Admin, Receptionist, Doctor</span></div>
</section>
<section class="notice" aria-label="Status scope"><strong>HTTP application responding</strong><p>This page confirms that the HTTP application can serve a response. It does not perform a database health check or verify protected API operations.</p></section>
<footer><span>Caraga State University &middot; ITE 18 Backend Project</span><span>2026</span></footer>
</main>
</body>
</html>`;
  }
}
