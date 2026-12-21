import '../config/env';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import mysql, { type Connection, type RowDataPacket } from 'mysql2/promise';
import { dbConfig } from '../config/db';
import { logger } from '../config/logger';

// columns added after a table was first created. CREATE TABLE IF NOT EXISTS skips tables
// that already exist, so older databases need these added separately
const addedColumns = [
  {
    table: 'users',
    column: 'password_changed_at',
    sql: 'ALTER TABLE users ADD COLUMN password_changed_at TIMESTAMP NULL DEFAULT NULL AFTER password_hash',
  },
  {
    table: 'users',
    column: 'token_version',
    sql: 'ALTER TABLE users ADD COLUMN token_version INT UNSIGNED NOT NULL DEFAULT 0 AFTER password_changed_at',
  },
  {
    table: 'notes',
    column: 'version',
    sql: 'ALTER TABLE notes ADD COLUMN version INT UNSIGNED NOT NULL DEFAULT 1 AFTER content',
  },
  {
    table: 'notes',
    column: 'starred',
    sql: 'ALTER TABLE notes ADD COLUMN starred BOOLEAN NOT NULL DEFAULT FALSE AFTER version',
  },
];

async function addMissingColumns(connection: Connection): Promise<void> {
  for (const { table, column, sql } of addedColumns) {
    try {
      const [rows] = await connection.query<RowDataPacket[]>(
        `SELECT 1 FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [table, column]
      );
      if (rows.length === 0) {
        await connection.query(sql);
        logger.info(`Added column ${table}.${column}`);
      }
    } catch (err) {
      throw new Error(`Failed to add column ${table}.${column}`, { cause: err });
    }
  }
}

// creates the tables from db/schema.sql. run with: npm run db:init
async function initDb(): Promise<void> {
  let connection: Connection | undefined;

  try {
    const schemaPath = path.join(__dirname, '..', '..', 'db', 'schema.sql');
    const sql = await readFile(schemaPath, 'utf8');

    // multipleStatements lets one query() run the whole file. only used here, never in the app pool
    connection = await mysql.createConnection({ ...dbConfig, multipleStatements: true });
    await connection.query(sql);
    await addMissingColumns(connection);
    logger.info('Database tables are ready');
  } catch (err) {
    logger.error({ err }, 'Failed to create database tables');
    process.exitCode = 1;
  } finally {
    if (connection) {
      await connection.end().catch((err: unknown) => logger.warn({ err }, 'Could not close the connection'));
    }
  }
}

void initDb();
