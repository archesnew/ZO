import { readFileSync, writeFileSync } from 'node:fs';
import { migrateWorld } from '../server/world.js';

const file = process.env.CITY_STATE_PATH || '.city-data/world.json';
const save = migrateWorld(JSON.parse(readFileSync(file, 'utf8')));
const serialized = JSON.stringify(save).replaceAll("'", "''");
const sql = "INSERT OR IGNORE INTO city_world (id, body) VALUES (1, '" + serialized + "');\n";
writeFileSync('city-import.sql', sql, { flag: 'wx' });
console.log('Saved city-import.sql.');
