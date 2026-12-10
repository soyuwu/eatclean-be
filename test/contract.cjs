const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { RequestMethod } = require('@nestjs/common')
const { METHOD_METADATA, PATH_METADATA, HTTP_CODE_METADATA, MODULE_METADATA } = require('@nestjs/common/constants')
const { AppModule } = require('../dist/app.module')

const visited = new Set()
const importing = new Set()
const owners = new Map()
const providerOwners = new Map()
const routes = []
function inspect(module) {
  assert.ok(!importing.has(module), 'Circular import of '+module.name)
  if (visited.has(module)) return
  visited.add(module)
  importing.add(module)
  for (const imported of Reflect.getMetadata(MODULE_METADATA.IMPORTS, module) ?? []) {
    inspect(imported.module ?? imported)
  }
  importing.delete(module)
  for (const provider of Reflect.getMetadata(MODULE_METADATA.PROVIDERS, module) ?? []) {
    if (typeof provider !== 'function') continue
    assert.ok(!providerOwners.has(provider), provider.name+' is registered in multiple modules')
    providerOwners.set(provider, module)
  }
  for (const controller of Reflect.getMetadata(MODULE_METADATA.CONTROLLERS, module) ?? []) {
    assert.ok(!owners.has(controller), controller.name + ' has multiple owners')
    owners.set(controller, module)
    for (const name of Object.getOwnPropertyNames(controller.prototype)) {
      const handler = controller.prototype[name]
      const method = Reflect.getMetadata(METHOD_METADATA, handler)
      if (method === undefined) continue
      const url = path.posix.join('/api', Reflect.getMetadata(PATH_METADATA, controller), Reflect.getMetadata(PATH_METADATA, handler)).replace(/\/$/, '')
      const status = Reflect.getMetadata(HTTP_CODE_METADATA, handler) ?? (method === RequestMethod.POST ? 201 : 200)
      routes.push([RequestMethod[method], url, status].join(' '))
    }
  }
}
inspect(AppModule)
const baseline = fs.readFileSync(path.join(__dirname, '../docs/API_CONTRACT.md'), 'utf8')
const expected = [...baseline.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) \| (\S+) \| (\d+) \|/gm)].map(match => match.slice(1).join(' '))
assert.equal(expected.length, 88)
assert.deepEqual(routes.sort(), expected.sort())
console.log('PASS: all '+expected.length+' method, path and success-status contracts match baseline')

// Check the frontend adapter expressions captured alongside the baseline routes.
const consumers = baseline.split('## Frontend consumers')[1].split('\n').filter(line => /^\| [a-z]+-/.test(line))
assert.equal(consumers.length, 82)
let variants = 0
for (const line of consumers) {
  const [,method,pathExpression] = line.split(' | ')
  const methods = [...method.matchAll(/'(GET|POST|PUT|PATCH|DELETE)'/g)].map(match => match[1])
  const paths = pathExpression.includes(' ? ') ? pathExpression.split(' ? ')[1].split(' : ') : [pathExpression]
  assert.equal(methods.length, paths.length, line)
  for (const [index, expression] of paths.entries()) {
    const segments = ('/api' + expression.replaceAll("'", '').split('?')[0]).split('/')
    const match = expected.some(route => {
      const [verb, pattern] = route.split(' ')
      const parts = pattern.split('/')
      return verb === methods[index] && parts.length === segments.length && parts.every((part, i) => part.startsWith(':') || part === segments[i])
    })
    assert.ok(match, line)
    variants++
  }
}
console.log('PASS: '+consumers.length+' frontend call sites map to backend endpoints ('+variants+' method/path variants)')
