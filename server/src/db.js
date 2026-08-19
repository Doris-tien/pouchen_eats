// MongoDB Atlas 連線（容器全域快取 + retry，冷啟動只連一次）
const { MongoClient } = require('mongodb');

const uri = process.env.MONGODB_URI;
if (!uri) throw new Error('缺少環境變數 MONGODB_URI');

let clientPromise = null;

async function connectWithRetry(attempt = 1) {
  try {
    const client = new MongoClient(uri, {
      retryWrites: true,
      retryReads: true,
      serverSelectionTimeoutMS: 5000, // 快速失敗，讓前端 retry 接手
      maxPoolSize: 10,
    });
    await client.connect();
    console.log('MongoDB connected');
    return client;
  } catch (e) {
    if (attempt >= 3) throw e;
    const wait = 1000 * 2 ** attempt;
    console.warn(`Mongo 連線失敗，${wait}ms 後重試 (${attempt}/3): ${e.message}`);
    await new Promise(r => setTimeout(r, wait));
    return connectWithRetry(attempt + 1);
  }
}

function getDb() {
  if (!clientPromise) {
    clientPromise = connectWithRetry().catch(e => { clientPromise = null; throw e; });
  }
  return clientPromise.then(c => c.db(process.env.MONGODB_DB || 'pouchen_eats'));
}

module.exports = { getDb };
