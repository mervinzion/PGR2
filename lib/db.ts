import { sql } from '@vercel/postgres';
import { Pool } from 'pg';

// This is for ensuring compatibility with Neon's connection pooling in serverless environments
export const db = new Pool({
  connectionString: process.env.POSTGRES_URL,
  ssl: {
    rejectUnauthorized: false, // Required for Neon
  },
});

export { sql };