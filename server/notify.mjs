import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import nodemailer from 'nodemailer';
import { getNotifyConfig } from './notify-config.mjs';

const run = promisify(execFile);
const CLI = process.env.WECOM_CLI || 'wecom-cli';

/**
 * 企业微信连接器 CLI 路径解析（不绑定具体用户名）
 * 优先级：.env 的 WECOM_CLI_SCRIPT > 自动探测常见安装位置 > 空（走 PATH 中的 wecom-cli）
 */
function resolveWecomScript() {
  if (process.env.WECOM_CLI_SCRIPT) return process.env.WECOM_CLI_SCRIPT;
  const home = os.homedir();
  const candidates = [
    path.join(home, '.workbuddy/binaries/node/cli-connector-packages/node_modules/@wecom/cli/bin/wecom.js'),
    path.join(home, '.workbuddy/binaries/node/cli-connector-packages/node_modules/@wecom/cli/dist/index.js'),
    path.join(home, '.codebuddy/binaries/node/cli-connector-packages/node_modules/@wecom/cli/bin/wecom.js'),
  ];
  return candidates.find(p => fs.existsSync(p)) || '';
}
const CLI_SCRIPT = resolveWecomScript();

/* ---------------------------------------------------------
   企业微信 CLI（连接器模式）
   --------------------------------------------------------- */

function parseCli(stdout) {
  const text = String(stdout || '');
  const start = text.indexOf('{');
  if (start < 0) return null;
  try { return JSON.parse(text.slice(start)); } catch { return null; }
}

async function cli(args) {
  const useScript = !!CLI_SCRIPT && fs.existsSync(CLI_SCRIPT);
  const command = useScript ? process.execPath : CLI;
  const cliArgs = useScript ? [CLI_SCRIPT, ...args] : args;
  let stdout;
  try {
    ({ stdout } = await run(command, cliArgs, { timeout: 30000, maxBuffer: 8 * 1024 * 1024 }));
  } catch (error) {
    const hint = error && error.code === 'ENOENT'
      ? '未找到企业微信连接器 CLI。请在 .env 配置 WECOM_CLI_SCRIPT 指向 wecom.js，或改用「自建应用」模式。'
      : (error && error.message) || '企业微信连接器调用失败';
    throw new Error(hint);
  }
  return parseCli(stdout) || { ok: true, raw: String(stdout || '').slice(0, 200) };
}

function authorizedUserId() {
  return cli(['identity', 'whoami']).then(data => {
    const context = String(data.extra_identity_context || '');
    const match = context.match(/授权真人用户身份：[\s\S]*?ID：(\S+)/);
    return match ? match[1] : '';
  });
}

async function resolveConnectorTargets(targets) {
  const resolved = [];
  const failed = [];
  const self = targets.some(t => ['授权人', '我', '自己', 'self', 'me'].includes(t));
  if (self) {
    try {
      const id = await authorizedUserId();
      if (id) resolved.push({ label: '授权人', chatId: id });
      else failed.push({ label: '授权人', message: '无法获取授权人身份' });
    } catch (error) {
      failed.push({ label: '授权人', message: error.message || '获取身份失败' });
    }
  }
  const names = targets.filter(t => !['授权人', '我', '自己', 'self', 'me'].includes(t));
  if (names.length) {
    let sessions = [];
    try {
      const data = await cli(['message', 'aibot', 'sessions', 'list']);
      sessions = Array.isArray(data.sessions) ? data.sessions : [];
    } catch (error) {
      names.forEach(name => failed.push({ label: name, message: error.message || '获取会话失败' }));
    }
    for (const name of names) {
      const hit = sessions.find(s => s.chat_name === name);
      if (hit) resolved.push({ label: name, chatId: hit.chat_id });
      else failed.push({ label: name, message: '该会话不在可发送的最近会话列表中' });
    }
  }
  return { resolved, failed };
}

/* ---------------------------------------------------------
   企业微信自建应用 API
   --------------------------------------------------------- */

const tokenCache = new Map();

async function wecomAccessToken(server) {
  const key = `${server.corpId}:${server.agentId}`;
  const cached = tokenCache.get(key);
  if (cached && cached.expires > Date.now()) return cached.token;
  const base = (server.apiBase || 'https://qyapi.weixin.qq.com').replace(/\/$/, '');
  const url = `${base}/cgi-bin/gettoken?corpid=${encodeURIComponent(server.corpId)}&corpsecret=${encodeURIComponent(server.secret)}`;
  const res = await fetch(url, { method: 'GET' });
  const data = await res.json();
  if (data.errcode && data.errcode !== 0) throw new Error(data.errmsg || `获取 token 失败（${data.errcode}）`);
  if (!data.access_token) throw new Error('企业微信未返回 access_token');
  tokenCache.set(key, { token: data.access_token, expires: Date.now() + (Number(data.expires_in || 7200) - 120) * 1000 });
  return data.access_token;
}

async function sendWecomApp(text, targets, server) {
  if (!server.corpId || !server.secret || !server.agentId) {
    return { ok: false, message: '自建应用模式需填写 CorpID / Secret / AgentID', sent: [], failed: [] };
  }
  if (!targets.length) return { ok: false, message: '未配置企业微信接收目标', sent: [], failed: [] };
  try {
    const token = await wecomAccessToken(server);
    const base = (server.apiBase || 'https://qyapi.weixin.qq.com').replace(/\/$/, '');
    const users = targets.filter(t => !/^@all$/i.test(t));
    const body = {
      touser: users.length ? users.map(u => u.replace(/^\|/, '')).join('|') : '@all',
      msgtype: 'text',
      text: { content: String(text).slice(0, 2048) },
      agentid: Number(server.agentId),
    };
    const res = await fetch(`${base}/cgi-bin/message/send?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (data.errcode && data.errcode !== 0) {
      return { ok: false, message: data.errmsg || `发送失败（${data.errcode}）`, sent: [], failed: targets.map(label => ({ label, message: data.errmsg || '发送失败' })) };
    }
    return { ok: true, sent: targets, failed: [], mode: 'app' };
  } catch (error) {
    return { ok: false, message: error.message || '自建应用发送失败', sent: [], failed: targets.map(label => ({ label, message: error.message || '发送失败' })) };
  }
}

/* ---------------------------------------------------------
   邮件：连接器 / SMTP
   --------------------------------------------------------- */

async function sendEmailConnector(text, subject, emails) {
  const file = path.join(os.tmpdir(), `anxin-notify-${Date.now()}-${Math.random().toString(36).slice(2)}.md`);
  fs.writeFileSync(file, text, 'utf8');
  try {
    const data = await cli(['mail', 'send', '--json', JSON.stringify({
      to: { emails }, subject, file_path: file, content_type: 'markdown',
    })]);
    if (data.error && data.error.message) {
      return { ok: false, message: data.error.message, sent: [], failed: emails.map(email => ({ label: email, message: data.error.message })) };
    }
    return { ok: true, sent: emails, failed: [] };
  } catch (error) {
    return { ok: false, message: error.message || '邮件发送失败', sent: [], failed: emails.map(email => ({ label: email, message: error.message || '发送失败' })) };
  } finally {
    try { fs.unlinkSync(file); } catch { /* ignore */ }
  }
}

async function sendEmailSmtp(text, subject, emails, server) {
  if (!server.host || !server.user || !server.password) {
    return { ok: false, message: 'SMTP 需填写服务器地址、账号与口令', sent: [], failed: [] };
  }
  try {
    const transporter = nodemailer.createTransport({
      host: server.host,
      port: Number(server.port) || 465,
      secure: !!server.secure,
      auth: { user: server.user, pass: server.password },
      connectionTimeout: 15000,
      greetingTimeout: 15000,
    });
    await transporter.verify();
    const from = server.from || server.user;
    await transporter.sendMail({ from, to: emails.join(', '), subject, text });
    transporter.close();
    return { ok: true, sent: emails, failed: [], mode: 'smtp' };
  } catch (error) {
    return { ok: false, message: error.message || 'SMTP 发送失败', sent: [], failed: emails.map(email => ({ label: email, message: error.message || '发送失败' })) };
  }
}

/* ---------------------------------------------------------
   短信：自定义网关 / 阿里云 / 腾讯云
   --------------------------------------------------------- */

function parseHeaders(raw) {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
  } catch {
    const out = {};
    for (const line of raw.split(/\r?\n/)) {
      const i = line.indexOf(':');
      if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
    return out;
  }
}

async function sendSmsCustom(text, phones, server) {
  const endpoint = String(server.endpoint || '').trim();
  if (!endpoint) return { ok: false, message: '未配置短信网关地址', sent: [], failed: [] };
  const headers = parseHeaders(server.headers);
  const sent = [];
  const failed = [];
  for (const phone of phones) {
    try {
      let url = endpoint;
      const options = { method: server.method === 'POST' ? 'POST' : 'GET', headers: { ...headers } };
      if (options.method === 'GET') {
        url = url.replace('{phone}', encodeURIComponent(phone)).replace('{message}', encodeURIComponent(text));
      } else {
        options.headers['Content-Type'] = options.headers['Content-Type'] || 'application/json';
        options.body = JSON.stringify({
          [server.phoneParam || 'phone']: phone,
          [server.messageParam || 'message']: text,
        });
      }
      const res = await fetch(url, options);
      if (res.ok) sent.push(phone);
      else failed.push({ label: phone, message: `网关返回 ${res.status}` });
    } catch (error) {
      failed.push({ label: phone, message: error.message || '短信发送失败' });
    }
  }
  return { ok: sent.length > 0, sent, failed };
}

function percentEncode(str) {
  return encodeURIComponent(String(str)).replace(/[!'()*]/g, c => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** 阿里云短信 SendSms（RPC 签名 HMAC-SHA1） */
async function sendSmsAliyun(text, phones, server) {
  if (!server.accessKey || !server.secret || !server.signName || !server.templateId) {
    return { ok: false, message: '阿里云短信需填写 AccessKey / Secret / 签名 / 模板 ID', sent: [], failed: [] };
  }
  const sent = [];
  const failed = [];
  for (const phone of phones) {
    try {
      const params = {
        AccessKeyId: server.accessKey,
        Action: 'SendSms',
        Format: 'JSON',
        PhoneNumbers: phone,
        RegionId: 'cn-hangzhou',
        SignName: server.signName,
        SignatureMethod: 'HMAC-SHA1',
        SignatureNonce: crypto.randomUUID(),
        SignatureVersion: '1.0',
        TemplateCode: server.templateId,
        TemplateParam: JSON.stringify({ content: text }),
        Timestamp: new Date().toISOString(),
        Version: '2017-05-25',
      };
      const canonical = Object.keys(params).sort()
        .map(k => `${percentEncode(k)}=${percentEncode(params[k])}`).join('&');
      const toSign = `GET&${percentEncode('/')}&${percentEncode(canonical)}`;
      const signature = crypto.createHmac('sha1', `${server.secret}&`).update(toSign).digest('base64');
      const url = `https://dysmsapi.aliyuncs.com/?Signature=${encodeURIComponent(signature)}&${canonical}`;
      const res = await fetch(url, { method: 'GET' });
      const data = await res.json();
      if (data.Code === 'OK') sent.push(phone);
      else failed.push({ label: phone, message: data.Message || data.Code || `网关返回 ${res.status}` });
    } catch (error) {
      failed.push({ label: phone, message: error.message || '阿里云短信发送失败' });
    }
  }
  return { ok: sent.length > 0, sent, failed, provider: 'aliyun' };
}

/** 腾讯云短信 SendSms（TC3-HMAC-SHA256 签名） */
async function sendSmsTencent(text, phones, server) {
  if (!server.accessKey || !server.secret || !server.signName || !server.templateId) {
    return { ok: false, message: '腾讯云短信需填写 SecretId / SecretKey / 签名 / 模板 ID', sent: [], failed: [] };
  }
  const service = 'sms';
  const host = 'sms.tencentcloudapi.com';
  const region = 'ap-guangzhou';
  const version = '2021-01-11';
  const action = 'SendSms';
  const timestamp = Math.floor(Date.now() / 1000);
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const payload = JSON.stringify({
    PhoneNumberSet: phones.map(p => (p.startsWith('+') ? p : `+86${p}`)),
    SmsSdkAppId: server.endpoint || '',
    TemplateID: server.templateId,
    SignName: server.signName,
    TemplateParamSet: [text],
  });

  function sha256(msg, enc) { return crypto.createHash('sha256').update(msg).digest(enc); }
  function hmac(key, msg) { return crypto.createHmac('sha256', key).update(msg).digest(); }

  try {
    const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${host}\n`;
    const signedHeaders = 'content-type;host';
    const hashedRequestPayload = sha256(payload, 'hex');
    const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\n${signedHeaders}\n${hashedRequestPayload}`;
    const credentialScope = `${date}/${service}/tc3_request`;
    const hashedCanonicalRequest = sha256(canonicalRequest, 'hex');
    const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${credentialScope}\n${hashedCanonicalRequest}`;
    const secretDate = hmac(`TC3${server.secret}`, date);
    const secretService = hmac(secretDate, service);
    const secretSigning = hmac(secretService, 'tc3_request');
    const signature = crypto.createHmac('sha256', secretSigning).update(stringToSign).digest('hex');
    const authorization = `TC3-HMAC-SHA256 Credential=${server.accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
    const res = await fetch(`https://${host}`, {
      method: 'POST',
      headers: {
        Authorization: authorization,
        'Content-Type': 'application/json; charset=utf-8',
        Host: host,
        'X-TC-Action': action,
        'X-TC-Timestamp': String(timestamp),
        'X-TC-Version': version,
        'X-TC-Region': region,
      },
      body: payload,
    });
    const data = await res.json();
    const response = data.Response || {};
    if (!response.Error && response.StatusSet && response.StatusSet.every(s => s.Code === 'Ok')) {
      return { ok: true, sent: phones, failed: [], provider: 'tencent' };
    }
    const message = response.Error ? `${response.Error.Code}: ${response.Error.Message}` : '腾讯云短信发送失败';
    return { ok: false, message, sent: [], failed: phones.map(label => ({ label, message })) };
  } catch (error) {
    return { ok: false, message: error.message || '腾讯云短信发送失败', sent: [], failed: phones.map(label => ({ label, message: error.message || '发送失败' })) };
  }
}

/* ---------------------------------------------------------
   统一发送入口
   --------------------------------------------------------- */

function renderMessage(template, context) {
  return String(template || '')
    .replace(/\{date\}/g, context.date || '')
    .replace(/\{shift\}/g, context.shift || '')
    .replace(/\{names\}/g, context.names || '')
    .replace(/\{message\}/g, context.message || '');
}

async function sendWecom(text, targets, server) {
  if ((server.mode || 'connector') === 'app') {
    return sendWecomApp(text, targets, server);
  }
  if (!targets.length) return { ok: false, message: '未配置企业微信接收目标', sent: [], failed: [] };
  const { resolved, failed } = await resolveConnectorTargets(targets);
  for (const item of resolved) {
    try {
      const data = await cli(['message', 'aibot', 'send', '--json', JSON.stringify({
        chat_id: item.chatId, msg_type: 'markdown', markdown: { content: text },
      })]);
      const errcode = Number(data.errcode || 0);
      if (errcode && errcode !== 0) failed.push({ label: item.label, message: data.errmsg || '企业微信返回错误' });
      else if (data.error && data.error.message) failed.push({ label: item.label, message: data.error.message });
      else item.sent = true;
    } catch (error) {
      failed.push({ label: item.label, message: error.message || '发送失败' });
    }
  }
  const sent = resolved.filter(x => x.sent).map(x => x.label);
  return { ok: sent.length > 0, sent, failed, mode: 'connector' };
}

async function sendEmail(text, subject, emails, server) {
  if (!emails.length) return { ok: false, message: '未配置邮箱收件人', sent: [], failed: [] };
  if ((server.mode || 'connector') === 'smtp') return sendEmailSmtp(text, subject, emails, server);
  return sendEmailConnector(text, subject, emails);
}

async function sendSms(text, phones, server) {
  if (!phones.length) return { ok: false, message: '没有可发送短信的手机号', sent: [], failed: [] };
  const provider = server.provider || 'custom';
  if (provider === 'aliyun') return sendSmsAliyun(text, phones, server);
  if (provider === 'tencent') return sendSmsTencent(text, phones, server);
  return sendSmsCustom(text, phones, server);
}

/**
 * 从权威状态 state.counselors 构建值班收件人，兼容旧的 config.staff。
 * 咨询师即值班人员，联系方式统一以咨询师档案为准。
 */
function recipientsFromState(current, config, ids) {
  const counselors = Array.isArray(current && current.counselors) ? current.counselors : [];
  const legacyStaff = config.staff || {};
  return ids.map(id => {
    const c = counselors.find(x => x.id === id) || {};
    const legacy = legacyStaff[id] || {};
    return {
      id,
      name: c.name || legacy.name || id,
      wecomChat: c.wecomChat || legacy.wecomChat || '',
      email: c.email || legacy.email || '',
      phone: c.phone || legacy.phone || '',
    };
  });
}

export async function notifyDuty({ date, shift = '', message = '', channels = [] }) {
  const config = getNotifyConfig();
  const { state: current } = await (await import('./db.mjs')).readState();
  const rows = (current.schedules || []).filter(r =>
    r.date === date && r.status !== 'stopped' && r.counselorId
  );
  const counselorIds = [...new Set(rows.map(r => r.counselorId))];
  const recipients = recipientsFromState(current, config, counselorIds);
  const names = recipients.map(r => r.name).join('、') || '暂无值班人员';
  const text = renderMessage(config.template, { date, shift, names, message });

  const results = {};
  if (channels.includes('wecom') && config.wecom.enabled) {
    const targets = recipients.map(r => r.wecomChat).filter(Boolean);
    if (config.wecom.targets && config.wecom.targets.length) targets.push(...config.wecom.targets);
    results.wecom = await sendWecom(text, [...new Set(targets)], config.wecom.server);
  }
  if (channels.includes('email') && config.email.enabled) {
    const emails = recipients.map(r => r.email).filter(Boolean);
    if (config.email.recipients && config.email.recipients.length) emails.push(...config.email.recipients);
    results.email = await sendEmail(text, `【安心驿站】${date} 值班通知`, [...new Set(emails)], config.email.server);
  }
  if (channels.includes('sms') && config.sms.enabled) {
    const phones = recipients.map(r => r.phone).filter(Boolean);
    results.sms = await sendSms(text, phones, config.sms.server);
  }
  return { ok: Object.values(results).some(r => r.ok), recipients: recipients.map(r => r.name), text, results };
}

export async function notifyTest({ channels = [] }) {
  const config = getNotifyConfig();
  const { state: current } = await (await import('./db.mjs')).readState().catch(() => ({ state: {} }));
  const text = '【安心驿站】通知渠道测试：这是一条测试消息。';
  const results = {};
  if (channels.includes('wecom') && config.wecom.enabled) {
    const targets = (config.wecom.server.mode === 'app')
      ? (config.wecom.targets || [])
      : (config.wecom.targets || []);
    results.wecom = await sendWecom(text, targets, config.wecom.server);
  }
  if (channels.includes('email') && config.email.enabled) {
    results.email = await sendEmail(text, '【安心驿站】通知渠道测试', config.email.recipients || [], config.email.server);
  }
  if (channels.includes('sms') && config.sms.enabled) {
    const counselors = Array.isArray(current.counselors) ? current.counselors : [];
    const phones = counselors.filter(c => c.status !== 'disabled').map(c => c.phone).filter(Boolean);
    results.sms = await sendSms(text, phones, config.sms.server);
  }
  return { ok: Object.values(results).some(r => r.ok), results };
}
