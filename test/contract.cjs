const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { RequestMethod } = require('@nestjs/common')
const { METHOD_METADATA, PATH_METADATA, HTTP_CODE_METADATA, MODULE_METADATA } = require('@nestjs/common/constants')
const { AppModule } = require('../dist/app.module')

const visited = new Set()
const owners = new Map()
const routes = []
function inspect(module) {
  if (visited.has(module)) return
  visited.add(module)
  for (const imported of Reflect.getMetadata(MODULE_METADATA.IMPORTS, module) ?? []) {
    inspect(imported.module ?? imported)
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
const baseline = fs.readFileSync(path.join(__dirname, '../docs/refactor/API_CONTRACT.md'), 'utf8')
const expected = [...baseline.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) \| (\S+) \| (\d+) \|/gm)].map(match => match.slice(1).join(' '))
assert.equal(expected.length, 87)
assert.deepEqual(routes.sort(), expected.sort())
console.log('PASS: all 87 method, path and success-status contracts match baseline')

