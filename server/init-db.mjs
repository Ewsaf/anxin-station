import 'dotenv/config';
import { startInfrastructure, shutdownInfrastructure } from './infra.mjs';
import { initDb } from './db.mjs';

try {
  console.log('[db:init] 启动基础设施…');
  await startInfrastructure();
  console.log('[db:init] 基础设施已启动，初始化表结构…');
  await initDb();
  console.log('[db:init] MySQL 表结构、账号与原始设计种子数据已就绪');
} catch (error) {
  console.error('[db:init] 失败：', error && error.stack ? error.stack : error);
  process.exitCode = 1;
} finally {
  await shutdownInfrastructure().catch(() => null);
}
