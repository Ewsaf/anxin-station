import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env') });

const SOURCE = path.join(ROOT, 'data/pglite-export.json');
if (!fs.existsSync(SOURCE)) throw new Error('缺少 data/pglite-export.json，请先导出 PGlite 数据');

const dump = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || 'anxin',
  password: process.env.MYSQL_PASSWORD || 'Anxin@2026',
  database: process.env.DB_NAME || 'anxin_station',
  charset: 'utf8mb4',
  timezone: 'Z',
  allowPublicKeyRetrieval: true,
  multipleStatements: false,
});

function columnName(name) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error('非法列名: ' + name);
  return '`' + name + '`';
}

function normalizeValue(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString().slice(0, 19).replace('T', ' ');
    }
  }
  return value;
}

try {
  for (const table of ['audit_logs', 'appointments', 'users', 'app_state']) {
    await pool.query(`DELETE FROM ${columnName(table)}`);
  }

  const order = ['app_state', 'users', 'appointments', 'audit_logs'];
  for (const table of order) {
    const rows = dump.tables[table] || [];
    for (const row of rows) {
      const keys = Object.keys(row);
      const cols = keys.map(columnName).join(',');
      const marks = keys.map(() => '?').join(',');
      const values = keys.map((key) => (row[key] === undefined ? null : normalizeValue(row[key])));
      await pool.query(`INSERT INTO ${columnName(table)} (${cols}) VALUES (${marks})`, values);
    }
    console.log(`[migrate] ${table}: ${rows.length} 行`);
  }

  const check = await pool.query('SELECT COUNT(*) AS n FROM users');
  const state = await pool.query('SELECT version FROM app_state WHERE id = 1 LIMIT 1');
  console.log(`[migrate] 完成，users=${check[0][0].n}，state.version=${state[0][0]?.version || 'n/a'}`);
} finally {
  await pool.end();
}
