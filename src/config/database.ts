import { Redis } from 'ioredis';
import { Pool } from 'pg';

export interface DatabaseConfig {
  redis: {
    host: string;
    port: number;
    password?: string;
    db: number;
    retryDelayOnFailover: number;
    maxRetriesPerRequest: number;
  };
  postgres: {
    host: string;
    port: number;
    database: string;
    user: string;
    password: string;
    ssl: boolean;
    max: number;
    idleTimeoutMillis: number;
    connectionTimeoutMillis: number;
  };
}

export class DatabaseManager {
  private redis: Redis;
  private postgres: Pool;

  constructor(config: DatabaseConfig) {
    this.redis = new Redis({
      host: config.redis.host,
      port: config.redis.port,
      password: config.redis.password,
      db: config.redis.db,
      retryDelayOnFailover: config.redis.retryDelayOnFailover,
      maxRetriesPerRequest: config.redis.maxRetriesPerRequest,
    });

    this.postgres = new Pool({
      host: config.postgres.host,
      port: config.postgres.port,
      database: config.postgres.database,
      user: config.postgres.user,
      password: config.postgres.password,
      ssl: config.postgres.ssl,
      max: config.postgres.max,
      idleTimeoutMillis: config.postgres.idleTimeoutMillis,
      connectionTimeoutMillis: config.postgres.connectionTimeoutMillis,
    });
  }

  getRedis(): Redis {
    return this.redis;
  }

  getPostgres(): Pool {
    return this.postgres;
  }

  async testConnections(): Promise<{ redis: boolean; postgres: boolean }> {
    const results = { redis: false, postgres: false };

    try {
      await this.redis.ping();
      results.redis = true;
    } catch (error) {
      console.error('Redis connection failed:', error);
    }

    try {
      const client = await this.postgres.connect();
      await client.query('SELECT 1');
      client.release();
      results.postgres = true;
    } catch (error) {
      console.error('PostgreSQL connection failed:', error);
    }

    return results;
  }

  async close(): Promise<void> {
    await this.redis.quit();
    await this.postgres.end();
  }
}

export const createDatabaseConfig = (): DatabaseConfig => ({
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
    db: parseInt(process.env.REDIS_DB || '0'),
    retryDelayOnFailover: 100,
    maxRetriesPerRequest: 3,
  },
  postgres: {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432'),
    database: process.env.POSTGRES_DB || 'voice_automation',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || 'password',
    ssl: process.env.NODE_ENV === 'production',
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  },
});
