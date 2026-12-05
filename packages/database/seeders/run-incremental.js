/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('../dist');

const SEEDERS_DIR = __dirname;
const APPLIED_STATE_FILE = path.join(SEEDERS_DIR, '.applied-seeders.json');

function loadApplied() {
  if (!fs.existsSync(APPLIED_STATE_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(APPLIED_STATE_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveApplied(list) {
  fs.writeFileSync(APPLIED_STATE_FILE, JSON.stringify(list, null, 2) + '\n', 'utf8');
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const fileArg = args.find((a) => !a.startsWith('--'));

  const allFiles = fs
    .readdirSync(SEEDERS_DIR)
    .filter((f) => f.endsWith('.seeder.js'))
    .sort();

  const targets = fileArg ? allFiles.filter((f) => f === fileArg || f.includes(fileArg)) : allFiles;
  if (targets.length === 0) {
    console.log('No matching *.seeder.js files found in seeders/.');
    return;
  }

  const applied = new Set(loadApplied());
  const prisma = new PrismaClient();

  try {
    let executedCount = 0;
    for (const file of targets) {
      if (!force && !fileArg && applied.has(file)) {
        continue;
      }
      const fullPath = path.join(SEEDERS_DIR, file);
      const src = fs.readFileSync(fullPath, 'utf8');
      if (!src.includes('module.exports')) {
        console.log(`⏭ Skipping legacy standalone seeder ${file}`);
        continue;
      }
      const mod = require(fullPath);
      if (typeof mod.run !== 'function') {
        console.log(`⏭ Skipping ${file} (no exported run(prisma) function)`);
        continue;
      }
      console.log(`▶ Running seeder: ${file}`);
      await mod.run(prisma);
      applied.add(file);
      executedCount++;
    }
    saveApplied(Array.from(applied).sort());
    console.log(`✔ Incremental seeder complete (${executedCount} executed).`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('❌ Incremental seeder error:', err);
  process.exit(1);
});
