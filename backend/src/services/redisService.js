const Redis = require('ioredis');
const logger = require('../utils/logger');

let client = null;

const getClient = () => {
  if (!client) {
    client = new Redis(process.env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    client.on('connect', () => logger.info('✅ Redis connected'));
    client.on('error', (err) => logger.error('Redis error:', err.message));
  }
  return client;
};

const set = async (key, value, ttlSeconds = 3600) => {
  const redis = getClient();
  await redis.setex(key, ttlSeconds, JSON.stringify(value));
};

const get = async (key) => {
  const redis = getClient();
  const data = await redis.get(key);
  return data ? JSON.parse(data) : null;
};

const del = async (key) => {
  const redis = getClient();
  await redis.del(key);
};

const flush = async (pattern) => {
  const redis = getClient();
  const keys = await redis.keys(pattern);
  if (keys.length > 0) await redis.del(...keys);
};

module.exports = { getClient, set, get, del, flush };
