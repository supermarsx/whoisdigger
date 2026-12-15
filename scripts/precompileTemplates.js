import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { dirnameCompat } from './dirnameCompat.js';

const baseDir = dirnameCompat();

export function precompileTemplates(
  outputDir = path.join(baseDir, '..', 'app', 'compiled-templates')
) {
  const templatesDir = path.join(baseDir, '..', 'app', 'html', 'templates');
  if (!fs.existsSync(templatesDir)) {
    return;
  }
  fs.mkdirSync(outputDir, { recursive: true });

  const handlebarBin = path.join(baseDir, '..', 'node_modules', 'handlebars', 'bin', 'handlebars');

  const partialNames = [];
  for (const file of fs.readdirSync(templatesDir).sort()) {
    if (path.extname(file) !== '.hbs') continue;
    const src = path.join(templatesDir, file);
    const result = spawnSync('node', [handlebarBin, src, '-s'], { encoding: 'utf8' });
    if (result.error || result.status !== 0) {
      console.error(`Failed to precompile ${file}`);
      process.exit(result.status || 1);
    }
    const compiled = result.stdout.trim();
    const name = file.slice(0, -4);
    const outPath = path.join(outputDir, name + '.js');
    if (name !== 'mainPanel') partialNames.push(name);
    fs.writeFileSync(outPath, `export default ${compiled};\n`);
  }

  const imports = partialNames.map(
    (name, i) => `import spec${i} from ${JSON.stringify('./' + name + '.js')};`
  );
  const entries = partialNames.map((name, i) => `  ${JSON.stringify(name)}: spec${i}`);
  fs.writeFileSync(
    path.join(outputDir, '_partials.js'),
    imports.join('\n') + '\nexport default {\n' + entries.join(',\n') + '\n};\n'
  );
}

if (path.basename(process.argv[1] || '') === 'precompileTemplates.js') {
  const dir = process.argv[2];
  precompileTemplates(dir && path.resolve(dir));
}
