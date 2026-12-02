import mysql from 'mysql2/promise';
import Redis from 'ioredis';

const MYSQL_HOST = process.env.MYSQL_HOST || '127.0.0.1';
const MYSQL_PORT = Number(process.env.MYSQL_PORT || 3306);
const MYSQL_USER = process.env.MYSQL_USER || 'anxin';
const MYSQL_PASSWORD = process.env.MYSQL_PASSWORD || 'Anxin@2026';
const DB_NAME = process.env.DB_NAME || 'anxin_station';
const REDIS_HOST = process.env.REDIS_HOST || '127.0.0.1';
const REDIS_PORT = Number(process.env.REDIS_PORT || 6379);

let mysqlPool = null;
let pool = null;
let redis = null;
let redisMode = '';

function toQuestionMarks(sql) {
  return String(sql).replace(/\$\d+/g, '?');
}

async function runQuery(executor, sql, params = []) {
  const [rows, fields] = await executor.query(toQuestionMarks(sql), params);
  const rowCount = Array.isArray(rows)
    ? rows.length
    : Number((rows && rows.affectedRows) || 0);
  return {
    rows: Array.isArray(rows) ? rows : [],
    rowCount,
    fields,
  };
}

export async function startInfrastructure() {
  console.log(`[infra] 连接 MySQL ${MYSQL_HOST}:${MYSQL_PORT}/${DB_NAME}…`);
  mysqlPool = mysql.createPool({
    host: MYSQL_HOST,
    port: MYSQL_PORT,
    user: MYSQL_USER,
    password: MYSQL_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    timezone: 'Z',
    allowPublicKeyRetrieval: true,
    namedPlaceholders: false,
    multipleStatements: false,
  });
  await runQuery(mysqlPool, 'SELECT 1 AS ok');

  pool = {
    query: (sql, params) => runQuery(mysqlPool, sql, params),
    connect: async () => {
      const conn = await mysqlPool.getConnection();
      return {
        query: (sql, params) => runQuery(conn, sql, params),
        release: () => conn.release(),
        raw: conn,
      };
    },
    end: async () => mysqlPool.end(),
    raw: mysqlPool,
  };

  console.log(`[infra] 连接真实 Redis ${REDIS_HOST}:${REDIS_PORT}…`);
  redis = new Redis({
    host: REDIS_HOST,
    port: REDIS_PORT,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: true,
    lazyConnect: false,
  });
  redis.on('error', () => {});
  await new Promise((resolve, reject) => {
    if (redis.status === 'ready') return resolve();
    const timer = setTimeout(() => reject(new Error('Redis 连接超时')), 5000);
    redis.once('ready', () => { clearTimeout(timer); resolve(); });
    redis.once('error', (error) => { clearTimeout(timer); reject(error); });
  });
  await redis.ping();
  redisMode = `redis://${REDIS_HOST}:${REDIS_PORT}`;

  console.log('[infra] MySQL + Redis 已就绪，缓存模式：' + redisMode);
  return { pool, redis, mysql: mysqlPool, redisMode };
}

export function getPool() {
  if (!pool) throw new Error('数据库尚未初始化');
  return pool;
}

export function getRedis() {
  if (!redis) throw new Error('Redis 尚未初始化');
  return redis;
}

export async function shutdownInfrastructure() {
  try { await redis?.quit(); } catch { /* ignore */ }
  try { await pool?.end(); } catch { /* ignore */ }
}
