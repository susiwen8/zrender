// Use the same esbuild CLI as the renderer build. Keep file:// previews usable.
const {execFileSync} = require('node:child_process');
const {readFileSync,writeFileSync} = require('node:fs');
const {join} = require('node:path');
const cli = process.env.HTML_TEXT_ESBUILD || 'esbuild';
const output = execFileSync(cli,['modes.ts','--target=es2020','--format=iife'],{
    cwd:__dirname,encoding:'utf8'
});
const source = readFileSync(join(__dirname,'modes.ts'),'utf8');
writeFileSync(join(__dirname,'modes.js'),output
    + 'document.getElementById("code").textContent = ' + JSON.stringify(source) + ';\n');
