import { defineConfig } from 'vite';
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const markdownFiles = readdirSync(process.cwd())
  .filter((file) => file.toLowerCase().endsWith('.md') && file.toLowerCase() !== 'readme.md')
  .sort((a, b) => a.localeCompare(b));
const readerDocuments = markdownFiles.map((id) => ({
  id,
  title: id.replace(/\.md$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(),
}));

export default defineConfig({
  base: '/System-Design/',
  define: { __READER_DOCUMENTS__: JSON.stringify(readerDocuments) },
  plugins: [{
    name: 'copy-study-document',
    closeBundle() {
      const publicDir = resolve('dist');
      mkdirSync(publicDir, { recursive: true });
      for (const file of markdownFiles) copyFileSync(resolve(file), resolve(publicDir, file));
    },
  }],
});
