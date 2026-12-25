
const sql = require('mssql/msnodesqlv8');

let poolPromise;

async function connectDB() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool({
      connectionString: process.env.DB_CONNECTION_STRING,
      options: {
        trustedConnection: true,
        trustServerCertificate: true
      },
      pool: {
        max: 10,
        min: 0,
        idleTimeoutMillis: 30000
      }
    })
      .connect()
      .catch((error) => {
        poolPromise = null;
        throw error;
      });
  }

  return poolPromise;
}

async function closeDB() {
  if (poolPromise) {
    const pool = await poolPromise;
    await pool.close();
    poolPromise = null;
  }
}

module.exports = { sql, connectDB, closeDB };
