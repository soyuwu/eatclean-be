// Compile the original controllers from Git objects for the persisted-data upgrade test.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const revision = '3a4f5c1'
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' })
const config = ts.parseJsonConfigFileContent(JSON.parse(git('show', revision + ':tsconfig.json')), ts.sys, '.')
const files = git('ls-tree', '-r', '--name-only', revision, '--', 'src').trim().split(/\r?\n/)
for (const file of files.filter(name => name.endsWith('.ts'))) {
  const js = ts.transpileModule(git('show', revision + ':' + file), {fileName:file,compilerOptions:config.options})
  const target = path.join('dist/refactor-baseline', path.relative('src', file).replace(/\.ts$/, '.js'))
  fs.mkdirSync(path.dirname(target), {recursive:true})
  fs.writeFileSync(target, js.outputText)
}
console.log('Prepared historical modules from ' + revision)
