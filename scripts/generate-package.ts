import fs from "fs";
import path from "path";

const featureName = process.argv[2];

if (!featureName) {
  console.error("❌ Please provide a feature name: npm run generate featureName");
  process.exit(1);
}

const featureNameLower = featureName.toLowerCase();
const basePath = path.join("src", "packages", featureNameLower);

if (fs.existsSync(basePath)) {
  console.error("❌ Feature already exists!");
  process.exit(1);
}

fs.mkdirSync(basePath, { recursive: true });

const files: Record<string, string> = {
  [`${featureNameLower}.controller.ts`]: `import { Request, Response } from "express";
import * as ${featureNameLower}Service from "./${featureNameLower}.service";

export async function get${featureName}Handler(req: Request, res: Response) {
  const data = await ${featureNameLower}Service.getAll${featureName}s();
  res.json({ data });
}
`,

  [`${featureNameLower}.service.ts`]: `import { prisma } from "../../core/prisma/client";
import promiseWrapper from "../../lib/promise_wrapper";
import { to${featureName}DTO } from "./${featureNameLower}.mapper";

export const getAll${featureName}s = async () => promiseWrapper(
  async (resolve) => {
    const result = await prisma.${featureNameLower}.findMany();
    return resolve(
      result.map(to${featureName}DTO)
    );
  }
);
`,

  [`${featureNameLower}.mapper.ts`]: `import type { ${featureName} } from "@prisma/client";
import type { ${featureName}DTO } from "./${featureNameLower}.dto";

// Transform DB result to DTO
export function to${featureName}DTO(entity: ${featureName}): ${featureName}DTO {
  return entity;
}
`,

  [`${featureNameLower}.dto.ts`]: `export type ${featureName}DTO = {
  id: number;
};
`,

  [`${featureNameLower}.schema.ts`]: `import { z } from "zod";

export const create${featureName}Schema = z.object({
  // define request validation here
});
`,

  [`${featureNameLower}.routes.ts`]: `import { Router } from "express";
import { get${featureName}Handler } from "./${featureNameLower}.controller";

const router = Router();

router.get("/${featureNameLower}s", get${featureName}Handler);

export default router;
`,

  ["index.ts"]: `export * from "./${featureNameLower}.controller";
export * from "./${featureNameLower}.service";
export * from "./${featureNameLower}.mapper";
export * from "./${featureNameLower}.dto";
export * from "./${featureNameLower}.schema";
export { default as ${featureName}Routes } from "./${featureNameLower}.routes";
`,
[`${featureNameLower}.factory.ts`]: `import { faker } from "@faker-js/faker";
import type { ${featureName} } from "@prisma/client";

export function create${featureName}Data(overrides: Partial<Omit<${featureName}, 'id'>> = {}): Omit<${featureName}, 'id'> {
  return {
    // Add your factory fields here using faker
    // Example: name: faker.person.fullName(),
    // Example: email: faker.internet.email(),
    ...overrides,
  };
}

export function create${featureName}s(count: number = 10): Omit<${featureName}, 'id'>[] {
  return Array.from({ length: count }, () => create${featureName}Data());
}
`,

  [`${featureNameLower}.seeder.ts`]: `import { type ${featureName} } from "@prisma/client";
import { create${featureName}s, create${featureName}Data } from "./${featureNameLower}.factory";
import { prisma } from "../../core/prisma/client";

export async function seed${featureName}s(count: number = 10) {
  console.log(\`🌱 Seeding \${count} ${featureNameLower}s...\`);
  
  const ${featureNameLower}sData = create${featureName}s(count);
  
  const created${featureName}s = await prisma.${featureNameLower}.createMany({
    data: ${featureNameLower}sData,
    skipDuplicates: true,
  });
  
  console.log(\`✅ Created \${created${featureName}s.count} ${featureNameLower}s\`);
  return created${featureName}s;
}

// Individual seeder function for more control
export async function seed${featureName}(data?: Partial<Omit<${featureName}, 'id'>>) {
  const ${featureNameLower}Data = create${featureName}Data(data);
  
  const created${featureName} = await prisma.${featureNameLower}.create({
    data: ${featureNameLower}Data,
  });
  
  console.log(\`✅ Created ${featureNameLower}: \${created${featureName}.id}\`);
  return created${featureName};
}
`,
};

for (const [file, content] of Object.entries(files)) {
  fs.writeFileSync(path.join(basePath, file), content);
}

console.log(`✅ Feature '${featureNameLower}' created in ${basePath}`);

// --- Inject into app.ts ---
const appFilePath = path.join("src", "app.ts");
let appFile = fs.readFileSync(appFilePath, "utf-8");

// 1. Add import if missing
const importStatement = `import { ${featureName}Routes } from './packages/${featureNameLower}';`;
if (!appFile.includes(importStatement)) {
  const lastImportIndex = appFile.lastIndexOf("import");
  const firstLineBreak = appFile.indexOf("\n", lastImportIndex);
  appFile =
    appFile.slice(0, firstLineBreak + 1) +
    importStatement +
    "\n" +
    appFile.slice(firstLineBreak + 1);
}

// 2. Add or update app.use('/api', ...)
const apiUseRegex = /app\.use\(\s*['"]\/api['"][^)]*\)/s;

if (apiUseRegex.test(appFile)) {
appFile = appFile.replace(
  apiUseRegex,
  (match) => {
    // Find the last line before the closing parenthesis
    const lines = match.split('\n');
    const lastLineIdx = lines.length - 1;
    // Find the line with '/api'
    // Check if the line before ')' ends with a comma
    const beforeParenIdx = lastLineIdx - 1;
    if (lines[beforeParenIdx] && !lines[beforeParenIdx].trim().endsWith(',')) {
      lines[beforeParenIdx] = lines[beforeParenIdx].replace(/(\S)(\s*)$/, '$1,$2');
    }
    // Insert the new route before the closing parenthesis
    lines.splice(beforeParenIdx + 1, 0, `  ${featureName}Routes`);
    return lines.join('\n');
  }
);
} else {
  // create new app.use('/api', ...)
  const appDeclarationIndex = appFile.indexOf("export const app");
  const insertIndex = appFile.indexOf("\n", appDeclarationIndex);
  appFile =
    appFile.slice(0, insertIndex + 1) +
    `\napp.use(\n  '/api',\n  ${featureName}Routes\n)\n\n` +
    appFile.slice(insertIndex + 1);
}

fs.writeFileSync(appFilePath, appFile, "utf-8");
console.log(`✅ Injected ${featureName}Routes into app.ts`);
