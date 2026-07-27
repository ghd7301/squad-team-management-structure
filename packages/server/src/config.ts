import { config } from 'dotenv';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// 部署包优先：从运行目录（cwd）加载 .env
config({ path: resolve(process.cwd(), '.env') });

// 开发环境：从 monorepo 根目录加载 .env
if (!process.env.DATABASE_URL) {
  config({ path: resolve(__dirname, '../../../.env') });
}

// 如果仍未找到，尝试从 example 加载默认值
if (!process.env.DATABASE_URL) {
  config({ path: resolve(__dirname, '../../../.env.example') });
}

export const env = {
  DATABASE_URL: process.env.DATABASE_URL || '',
  SERVER_PORT: parseInt(process.env.SERVER_PORT || '3000', 10),
  SERVER_HOST: process.env.SERVER_HOST || '0.0.0.0',
  JWT_SECRET: process.env.JWT_SECRET || (() => { throw new Error('JWT_SECRET 未配置，请在 .env 中设置'); })(),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '',
  QQ_CONNECT_APP_ID: process.env.QQ_CONNECT_APP_ID || '',
  QQ_CONNECT_APP_KEY: process.env.QQ_CONNECT_APP_KEY || '',
  QQ_CONNECT_REDIRECT_URI: process.env.QQ_CONNECT_REDIRECT_URI || '',
  STEAM_API_KEY: process.env.STEAM_API_KEY || '',
  API_KEY: process.env.API_KEY || '',
};
