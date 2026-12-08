import dotenv from 'dotenv';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

if (process.env.NODE_ENV !== 'production' && !process.env['DATABASE_URL']) {
  dotenv.config({ path: '.env.local' });
  dotenv.config();
}

export const contract = contractFromJson<Contract>(contractJson);

function createDb() {
  return postgres({
    contract,
    url: process.env['DATABASE_URL']!,
  });
}

const globalForDb = globalThis as unknown as {
  __engajaDb?: ReturnType<typeof createDb>;
};

export const db = globalForDb.__engajaDb ?? createDb();

if (process.env.NODE_ENV !== 'production') {
  globalForDb.__engajaDb = db;
}
