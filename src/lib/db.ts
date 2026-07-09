import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost:5432/poledoc',
});

// Auto-run migrations on startup
const initDb = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tutor_sessions (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        mode VARCHAR(50) NOT NULL,
        project_id INTEGER,
        document_id INTEGER,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS tutor_messages (
        id SERIAL PRIMARY KEY,
        session_id INTEGER REFERENCES tutor_sessions(id) ON DELETE CASCADE,
        role VARCHAR(50) NOT NULL,
        content TEXT NOT NULL,
        thinking TEXT,
        source VARCHAR(50) DEFAULT 'cloud',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_tutor_messages_session ON tutor_messages(session_id);
    `);

    // Ensure documents table has topic_id column for folder organization
    await pool.query(`
      ALTER TABLE documents ADD COLUMN IF NOT EXISTS topic_id INTEGER REFERENCES topics(id) ON DELETE SET NULL;
    `);

    // Persistent memory: one row per user_id, data JSONB holds profile + summary
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_memory (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL DEFAULT 1 UNIQUE,
        data JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    console.log('✅ Tutor session & message tables initialized successfully.');
  } catch (error) {
    console.error('❌ Failed to initialize tutor database tables:', error);
  }
};

initDb();

export default pool;
