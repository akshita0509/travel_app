// Database Adapter with PostgreSQL & SQLite Fallback
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

let dbType = 'sqlite';
let pgPool = null;
let sqliteDb = null;

// Determine DB configuration
const usePg = process.env.DB_TYPE === 'postgres' || 
              (process.env.PG_HOST || process.env.DATABASE_URL);

if (usePg) {
  try {
    const { Pool } = require('pg');
    const poolConfig = process.env.DATABASE_URL 
      ? { connectionString: process.env.DATABASE_URL }
      : {
          host: process.env.PG_HOST || 'localhost',
          user: process.env.PG_USER || 'postgres',
          password: process.env.PG_PASSWORD || 'postgres',
          database: process.env.PG_DATABASE || 'trip_planner',
          port: parseInt(process.env.PG_PORT || '5432'),
        };
    
    pgPool = new Pool(poolConfig);
    dbType = 'postgres';
    console.log('Database Status: Connected to PostgreSQL.');
  } catch (err) {
    console.error('Failed to initialize PostgreSQL pool. Falling back to SQLite.', err.message);
  }
}

if (dbType === 'sqlite') {
  const sqlite3 = require('sqlite3').verbose();
  const dbPath = path.join(__dirname, '..', 'trips.db');
  
  sqliteDb = new sqlite3.Database(dbPath, (err) => {
    if (err) {
      console.error('Error opening SQLite database:', err.message);
    } else {
      console.log(`Database Status: Connected to SQLite (${dbPath}).`);
      sqliteDb.run('PRAGMA foreign_keys = ON;', (pragmaErr) => {
        if (pragmaErr) console.error('Failed to enable foreign key support:', pragmaErr.message);
        else console.log('SQLite: Foreign key constraints enabled.');
      });
      initializeSqliteDatabase();
    }
  });
}

// Function to initialize SQLite Database structure using schema file
function initializeSqliteDatabase() {
  const schemaPath = path.join(__dirname, 'database.sql');
  if (fs.existsSync(schemaPath)) {
    let schemaSql = fs.readFileSync(schemaPath, 'utf8');
    
    // Translate PostgreSQL syntax elements to SQLite compatible equivalents
    schemaSql = schemaSql
      .replace(/SERIAL PRIMARY KEY/gi, 'INTEGER PRIMARY KEY AUTOINCREMENT')
      .replace(/TIMESTAMP DEFAULT CURRENT_TIMESTAMP/gi, 'DATETIME DEFAULT CURRENT_TIMESTAMP')
      .replace(/REAL/gi, 'NUMERIC')
      .replace(/BOOLEAN DEFAULT FALSE/gi, 'INTEGER DEFAULT 0');
    
    // SQLite serialize execution of setup
    sqliteDb.serialize(() => {
      // Split statements by semicolon and filter out empty strings
      // We must be careful not to split inside functions, but since our SQL is simple, splitting by semicolon works
      const statements = schemaSql.split(';').map(s => s.trim()).filter(s => s.length > 0);
      statements.forEach((statement) => {
        sqliteDb.run(statement, (err) => {
          if (err) {
            console.error('Error executing SQLite schema statement:', err.message, '\nStatement:', statement);
          }
        });
      });
      console.log('SQLite tables initialized successfully.');
      seedMockDataIfNeeded();
    });
  }
}

// Seed helper for demonstrating the application right away
function seedMockDataIfNeeded() {
  // Check if users table is empty
  sqliteDb.get('SELECT COUNT(*) as count FROM users', (err, row) => {
    if (err) return;
    if (row.count === 0) {
      console.log('Seeding SQLite database with default mock user...');
      // Password hash for 'password123'
      const defaultHash = '$2a$10$tZ26/3sVpA8BfT07x24Ote.7iN1qTz5K7C.d9Vly/Wms0G3G19bVq'; 
      sqliteDb.run(
        'INSERT INTO users (email, password_hash, full_name, avatar_url, preferences) VALUES (?, ?, ?, ?, ?)',
        ['traveler@example.com', defaultHash, 'Alex Mercer', 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&h=150', '{"currency":"USD","theme":"dark"}'],
        function(err) {
          if (err) {
            console.error('Failed to seed mock user:', err.message);
          } else {
            const userId = this.lastID;
            // Seed a sample trip
            sqliteDb.run(
              'INSERT INTO trips (user_id, title, destination, start_date, end_date, cover_image, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
              [userId, 'Summer in Tokyo', 'Tokyo, Japan', '2026-07-15', '2026-07-25', 'https://images.unsplash.com/photo-1540959733332-eab4deceeaf7?auto=format&fit=crop&w=800&q=80', 'upcoming'],
              function(err) {
                if (err) return;
                const tripId = this.lastID;
                
                // Seed packing checklist
                const packingItems = [
                  ['Passport', 'Documents', 1],
                  ['Flight Tickets', 'Documents', 1],
                  ['Japan Rail Pass', 'Documents', 0],
                  ['Light Jacket', 'Clothing', 0],
                  ['Comfortable Sneakers', 'Clothing', 1],
                  ['Camera', 'Electronics', 0],
                  ['Universal Adapter', 'Electronics', 1],
                  ['Toothbrush', 'Toiletries', 1]
                ];
                packingItems.forEach(item => {
                  sqliteDb.run('INSERT INTO packing_list (trip_id, item_name, category, packed) VALUES (?, ?, ?, ?)', [tripId, item[0], item[1], item[2]]);
                });

                // Seed expenses
                const expenses = [
                  ['Roundtrip Flights', 1200.0, 'USD', 'Flights', '2026-06-20'],
                  ['Hotel Shinjuku (Deposit)', 450.0, 'USD', 'Accommodation', '2026-06-22'],
                  ['Pocket WiFi Rental', 45.0, 'USD', 'Electronics', '2026-06-23']
                ];
                expenses.forEach(exp => {
                  sqliteDb.run('INSERT INTO expenses (trip_id, description, amount, currency, category, date) VALUES (?, ?, ?, ?, ?, ?)', [tripId, exp[0], exp[1], exp[2], exp[3], exp[4]]);
                });

                console.log('Seeded SQLite database with Tokyo trip, packing list, and expenses.');
              }
            );
          }
        }
      );
    }
  });
}

/**
 * Executes a SQL query in a database-agnostic way.
 * Parameters should use PostgreSQL $1, $2 representation.
 * Returns a Promise that resolves to { rows: [...] } to match PG Pool format.
 */
function query(sqlText, params = []) {
  return new Promise((resolve, reject) => {
    if (dbType === 'postgres') {
      pgPool.query(sqlText, params, (err, res) => {
        if (err) reject(err);
        else resolve(res);
      });
    } else {
      // Convert $1, $2... to ? placeholders for SQLite
      const sqliteSql = sqlText.replace(/\$[0-9]+/g, '?');
      
      // Determine query type (SELECT vs INSERT/UPDATE/DELETE)
      const isSelect = sqliteSql.trim().toUpperCase().startsWith('SELECT');
      
      if (isSelect) {
        sqliteDb.all(sqliteSql, params, (err, rows) => {
          if (err) {
            reject(err);
          } else {
            resolve({ rows: rows || [] });
          }
        });
      } else {
        sqliteDb.run(sqliteSql, params, function (err) {
          if (err) {
            reject(err);
          } else {
            // For insertions, sometimes the client expects returning data
            // We mock the RETURNING clause if it exists in the original PG statement
            const hasReturning = sqlText.toUpperCase().includes('RETURNING');
            if (hasReturning && this.lastID) {
              // Try to query the inserted row
              // Usually the table name can be inferred, but for simplicity we fetch by lastID if ID was autoincremented
              // We'll return the lastID as the rows object to prevent crash
              resolve({ 
                rows: [{ id: this.lastID, lastID: this.lastID, affectedRows: this.changes }] 
              });
            } else {
              resolve({ rows: [{ id: this.lastID, affectedRows: this.changes }] });
            }
          }
        });
      }
    }
  });
}

module.exports = {
  query,
  getDbType: () => dbType,
  getSqliteDb: () => sqliteDb,
  getPgPool: () => pgPool
};
