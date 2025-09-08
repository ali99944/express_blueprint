import fs from 'fs-extra';
import path from 'path';
import { execSync } from 'child_process';

async function main() {
  console.log('🚀 Setting up project...');

  // 1. Copy .env.example → .env if it doesn't exist
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) {
    await fs.copyFile(path.resolve(process.cwd(), '.env.example'), envPath);
    console.log('✅ Created .env from .env.example');
  }

  // 2. Install dependencies
  console.log('📦 Installing dependencies...');
  execSync('npm install', { stdio: 'inherit' });

  // 3. Run database migrations
  console.log('🗄️ Running database migrations...');
  execSync('npx prisma migrate dev --name init', { stdio: 'inherit' });

  // 4. Seed database (optional)
  console.log('🌱 Seeding database...');
  execSync('npm run seed', { stdio: 'inherit' });

  // 5. Optional: Initialize git if needed
  if (!fs.existsSync(path.resolve(process.cwd(), '.git'))) {
    execSync('git init', { stdio: 'inherit' });
    console.log('✅ Git initialized');
  }

  console.log('🎉 Project setup complete!');
}

main().catch(err => {
  console.error('❌ Setup failed', err);
  process.exit(1);
});
