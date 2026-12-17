const assert = require('node:assert/strict')
const test = require('node:test')
const { getMinSelectableDeliveryDate, buildFiveDaySchedule, toIsoDate } = require('../dist/catalog/schedule')
const { CatalogService } = require('../dist/catalog/catalog.service')
const { AccountService } = require('../dist/account/account.service')
const { OrdersService } = require('../dist/orders/orders.service')
const { bootstrapAdmin } = require('../dist/database/bootstrap-admin')

function shipmentFixture() {
  const records = ['one', 'two'].map(id => ({
    order: { id, order_code: id }, package_name: 'Package', package_code: 'P',
    payment: { status: 'PAID', amount: 100000 },
    order_deliveries: [{ id: 'delivery-' + id, day_sequence: 1, status: 'SCHEDULED' }],
    order_items: [],
  }))
  const state = { orders: records, reviews: [] }
  const calls = []
  const shipment = {
    id: 'shipment', order_delivery_id: 'delivery-one', carrier_id: 'simulation',
    carrier_code: 'SIMULATED', carrier_name: 'Mô phỏng nội bộ', tracking_code: 'SIM-test',
    fee: '18000', is_simulated: true, is_active: null, status: 'FAILED',
    booked_at: new Date('2026-12-17T01:00:00Z'),
  }
  const manager = { query: async (sql, params) => { calls.push({ sql, params }); return [shipment] } }
  const service = new OrdersService({ access: async (_scope, _header, action) => action(state, manager) }, {})
  return { service, state, calls, manager }
}

test('customer order list batches shipments and retains failed shipments and unbooked deliveries', async () => {
  const { service, calls } = shipmentFixture()
  const result = await service.list('Bearer test')
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].params, [['delivery-one', 'delivery-two']])
  assert.equal(result[0].deliveries[0].shipment.status, 'FAILED')
  assert.equal(result[0].deliveries[0].shipment.is_active, null)
  assert.equal(result[0].deliveries[0].shipment.carrier_code, 'SIMULATED')
  assert.equal(result[0].deliveries[0].shipment.fee, 18000)
  assert.equal(result[0].deliveries[0].shipment.booked_at, '2026-12-17T01:00:00.000Z')
  assert.equal(result[1].deliveries[0].shipment, null)
  assert.equal(result[0].total_paid_amount, 100000)
  assert.deepEqual(result[0].deliveries[0].meals, [])
})

test('customer detail scopes shipment lookup to the owned order and rejects unknown codes first', async () => {
  const { service, calls } = shipmentFixture()
  await assert.rejects(service.get('Bearer test', 'someone-elses-order'), error => error.getStatus() === 404)
  assert.equal(calls.length, 0)
  const result = await service.get('Bearer test', 'one')
  assert.deepEqual(calls[0].params, [['delivery-one']])
  assert.equal(result.deliveries[0].shipment.tracking_code, 'SIM-test')
})

test('empty customer order lists skip shipment queries; lookup failures are not reported as no shipment', async () => {
  const { service, state, calls, manager } = shipmentFixture()
  manager.query = async () => { throw new Error('shipment storage unavailable') }
  await assert.rejects(service.get('Bearer test', 'one'), /shipment storage unavailable/)
  state.orders = []
  assert.deepEqual(await service.list('Bearer test'), [])
  assert.equal(calls.length, 0)
})

test('the first delivery skips the weekend and a five-day package crosses weeks', () => {
  assert.equal(toIsoDate(getMinSelectableDeliveryDate(new Date(2026, 11, 3))), '2026-12-07')
  const schedule = buildFiveDaySchedule('2026-12-04', [{week_start_date:'2026-11-30', published_at:'published'}])
  assert.deepEqual(schedule.map(day => day.delivery_date), ['2026-12-04','2026-12-07','2026-12-08','2026-12-09','2026-12-10'])
  assert.deepEqual(schedule.map(day => day.is_menu_published), [true,false,false,false,false])
})

test('public pricing uses current zones and five daily shipping charges', async () => {
  const deliveryZone = { id: 'test-zone', is_active: true }
  const catalog = new CatalogService({
    read: async () => ({
      delivery_zones: [deliveryZone],
      packages: [],
      weekly_menus: [],
      dishes: [],
      add_on_products: [],
    }),
    allergens: async () => [],
    fee: async id => id === deliveryZone.id ? 18000 : undefined,
  })
  const [zone] = await catalog.getZones()
  const quote = await catalog.quote(zone.id)
  assert.equal(quote.total_delivery_fee, quote.delivery_fee_per_day * 5)
  await assert.rejects(catalog.quote('absent-zone'), error => error.getStatus() === 404)
})

test('optional session reads return guest data while storage failures propagate', async () => {
  const accounts = new AccountService({withSession: async () => { throw new Error('storage unavailable') }})
  assert.equal(await accounts.readOptional('identity',undefined, () => 'private', 'guest'), 'guest')
  assert.equal(await accounts.readOptional('identity','wrong-format', () => 'private', 'guest'), 'guest')
  await assert.rejects(accounts.readOptional('identity','Bearer opaque', () => 'private', 'guest'), /storage unavailable/)
})

test('bootstrap creates one hashed admin and refuses to replace an existing admin', async () => {
  const inserted = []
  let admins = 0
  const manager = {
    query: async () => [],
    findOneBy: async () => ({ id: 'admin', code: 'ADMIN' }),
    countBy: async (_table, where) => where.role_id ? admins : 0,
    insert: async (table, row) => {
      inserted.push({ table, row })
      if (table === 'users') admins++
    },
  }
  const source = { transaction: work => work(manager) }
  await bootstrapAdmin(source, {
    email: '  ADMIN@example.com ',
    name: ' First Admin ',
    password: 'a-private-password',
  })
  assert.equal(inserted.length, 2)
  assert.equal(inserted[0].row.email, 'admin@example.com')
  assert.equal(inserted[0].row.role_id, 'admin')
  assert.equal(inserted[0].row.full_name, 'First Admin')
  assert.notEqual(inserted[0].row.password_hash, 'a-private-password')
  assert.match(inserted[0].row.password_hash, /^[a-f0-9]{32}:[a-f0-9]{128}$/)
  assert.equal(inserted[1].table, 'customer_profiles')
  await assert.rejects(bootstrapAdmin(source, {
    email: 'another@example.com',
    name: 'Another Admin',
    password: 'another-private-password',
  }), /An admin account already exists/)
  assert.equal(inserted.length, 2)
})

test('SePay payment code extraction supports bank memos, truncated code fallback and bigint bounds', () => {
  const { extractPaymentCodes } = require('../dist/webhooks/sepay')
  assert.deepEqual(extractPaymentCodes({ code: 'DH1712345678901', content: null }, 'DH'), ['1712345678901'])
  assert.deepEqual(
    extractPaymentCodes(
      { code: null, content: 'MBVCB.5829104212.049123.DH1712345678901.CT tu 0123456789 NGUYEN VAN A' },
      'DH',
    ),
    ['1712345678901'],
  )
  assert.deepEqual(
    extractPaymentCodes(
      { code: 'DH1712345678', content: 'NGUYEN VAN A chuyen tien DH1712345678901' },
      'DH',
    ),
    ['1712345678901', '1712345678'],
  )
  assert.deepEqual(extractPaymentCodes({ code: null, content: 'Chuyen tien DH 1712345678901' }, ''), [
    '1712345678901',
  ])
  assert.deepEqual(extractPaymentCodes({ code: null, content: 'Chuyen tien an trua 125000' }, 'DH'), [])
  assert.deepEqual(extractPaymentCodes({ code: 'DH9999999999999999999', content: null }, 'DH'), [])
})

test('SePay payment instruction builds dynamic VietQR URL when bank and account are configured', () => {
  const { buildSepayPaymentInstruction } = require('../dist/webhooks/sepay')
  assert.equal(
    buildSepayPaymentInstruction({ payos_order_code: 1712345678901, amount: 740000 }, {}),
    null,
  )
  assert.deepEqual(
    buildSepayPaymentInstruction(
      { payos_order_code: 1712345678901, amount: 740000 },
      {
        accountNumber: '0345176062',
        bankCode: 'MBBank',
        accountName: 'NGUYEN VU QUANG HUY',
        transferPrefix: 'DH',
      },
    ),
    {
      bank_code: 'MBBank',
      bank_name: 'MBBank',
      account_number: '0345176062',
      account_name: 'NGUYEN VU QUANG HUY',
      transfer_content: 'DH1712345678901',
      amount: 740000,
      qr_url: 'https://qr.sepay.vn/img?acc=0345176062&bank=MBBank&amount=740000&des=DH1712345678901&template=compact',
    },
  )
})

test('SePay webhook authenticates, locks operations plan, validates incoming payment and confirms it once', async t => {
  const { WebhooksRepository } = require('../dist/webhooks/webhooks.repository')
  const { WebhooksService } = require('../dist/webhooks/webhooks.service')
  const { WebhooksController } = require('../dist/webhooks/webhooks.controller')
  const oldKey = process.env.SEPAY_WEBHOOK_API_KEY
  const oldAccount = process.env.SEPAY_ACCOUNT_NUMBER
  process.env.SEPAY_WEBHOOK_API_KEY = ' test-secret '
  process.env.SEPAY_ACCOUNT_NUMBER = '0123456789'
  t.after(() => {
    if (oldKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY
    else process.env.SEPAY_WEBHOOK_API_KEY = oldKey
    if (oldAccount === undefined) delete process.env.SEPAY_ACCOUNT_NUMBER
    else process.env.SEPAY_ACCOUNT_NUMBER = oldAccount
  })

  const statements = []
  const sentEmails = []
  const payment = {
    id: 'payment-1',
    order_id: 'order-1',
    payos_order_code: '1712345678901',
    amount: '125000',
    payment_status: 'UNPAID',
    transaction_ref: null,
    expires_at: new Date(Date.now() + 60_000),
    is_expired: false,
    order_status: 'PLACED',
    order_code: 'EC-TEST-01',
    package_name: 'Gói FIT 3',
    customer_email: 'buyer@example.test',
    customer_name: 'Nguyen Van A',
  }
  const database = {
    transaction: work => work({
      query: async (sql, params) => {
        statements.push({sql, params})
        if (sql.includes('pg_advisory_xact_lock_shared(312, 2)')) return []
        if (sql.includes('SELECT p.id')) return [payment]
        if (sql.includes('FROM order_deliveries d')) return []
        if (sql.includes('WHERE transaction_ref=$1')) return []
        if (sql.includes('UPDATE payments')) return [{id: payment.id}]
        if (sql.includes('UPDATE orders')) return [{id: payment.order_id}]
        throw new Error('Unexpected query: ' + sql)
      },
    }),
  }
  const mail = {
    sendPaymentConfirmed: async data => {
      sentEmails.push(data)
      return true
    },
  }
  const service = new WebhooksService(new WebhooksRepository(database), mail)
  const controller = new WebhooksController(service)

  await assert.rejects(
    controller.receiveSepay('Apikey wrong', {}),
    error => error.getStatus() === 401,
  )
  await assert.rejects(
    controller.receiveSepay('Apikey test-secret', { id: -1 }),
    error => error.getStatus() === 400,
  )
  assert.deepEqual(
    await controller.receiveSepay('Apikey test-secret', {
      id: 0,
      gateway: 'SePay',
      accountNumber: '0000000000',
      subAccount: null,
      code: 'SEPAYTEST',
      content: 'SEPAY TEST WEBHOOK',
      transferType: 'in',
      transferAmount: 10000,
      referenceCode: 'TEST1796643528',
    }),
    { success: true, received: true, processed: false, reason: 'unexpected_account' },
  )

  const result = await controller.receiveSepay('Apikey test-secret', {
    id: 871,
    gateway: 'Vietcombank',
    accountNumber: '0123456789',
    subAccount: '',
    code: null,
    content: 'MBVCB.5829104212.049123.DH1712345678901.CT tu 0999999999 NGUYEN VAN A',
    transferType: 'in',
    transferAmount: 125000,
    referenceCode: 'bank-ref-1',
  })
  assert.deepEqual(result, {success: true, received: true, processed: true})
  assert.ok(statements[0].sql.includes('pg_advisory_xact_lock_shared(312, 2)'))
  assert.equal(statements.filter(statement => statement.sql.includes('UPDATE payments')).length, 1)
  assert.equal(statements.filter(statement => statement.sql.includes('UPDATE orders')).length, 1)
  assert.deepEqual(statements.find(statement => statement.sql.includes('UPDATE payments')).params, [
    'payment-1',
    'bank-ref-1',
  ])
  assert.deepEqual(sentEmails, [
    {
      to: 'buyer@example.test',
      customerName: 'Nguyen Van A',
      orderCode: 'EC-TEST-01',
      packageName: 'Gói FIT 3',
      amount: 125000,
      transactionRef: 'bank-ref-1',
    },
  ])
})

test('SePay webhook acknowledges with success:true and skips updates for mismatched, expired, locked or duplicate events', async t => {
  const { WebhooksRepository } = require('../dist/webhooks/webhooks.repository')
  const { WebhooksService } = require('../dist/webhooks/webhooks.service')
  const oldKey = process.env.SEPAY_WEBHOOK_API_KEY
  const oldAccount = process.env.SEPAY_ACCOUNT_NUMBER
  process.env.SEPAY_WEBHOOK_API_KEY = 'test-secret'
  process.env.SEPAY_ACCOUNT_NUMBER = '0123456789'
  t.after(() => {
    if (oldKey === undefined) delete process.env.SEPAY_WEBHOOK_API_KEY
    else process.env.SEPAY_WEBHOOK_API_KEY = oldKey
    if (oldAccount === undefined) delete process.env.SEPAY_ACCOUNT_NUMBER
    else process.env.SEPAY_ACCOUNT_NUMBER = oldAccount
  })

  const createService = ({ payment, lockedPlan = [], existingRef = [] }) => {
    const statements = []
    const database = {
      transaction: work => work({
        query: async sql => {
          statements.push(sql)
          if (sql.includes('pg_advisory_xact_lock_shared(312, 2)')) return []
          if (sql.includes('SELECT p.id')) return payment ? [payment] : []
          if (sql.includes('FROM order_deliveries d')) return lockedPlan
          if (sql.includes('WHERE transaction_ref=$1')) return existingRef
          throw new Error('Unexpected write query: ' + sql)
        },
      }),
    }
    const sentEmails = []
    const mail = {
      sendPaymentConfirmed: async data => {
        sentEmails.push(data)
        return true
      },
    }
    return { service: new WebhooksService(new WebhooksRepository(database), mail), statements, sentEmails }
  }

  const basePayment = {
    id: 'payment-1',
    order_id: 'order-1',
    payos_order_code: '1712345678901',
    amount: '125000',
    payment_status: 'UNPAID',
    transaction_ref: null,
    expires_at: new Date(Date.now() + 60_000),
    is_expired: false,
    order_status: 'PLACED',
  }
  const baseEvent = {
    id: 872,
    accountNumber: '0123456789',
    code: 'DH1712345678901',
    transferType: 'in',
    transferAmount: 125000,
    referenceCode: 'bank-ref-1',
  }

  const hasWrite = statements => statements.some(sql => /^\s*UPDATE\s/i.test(sql))

  {
    const { service, statements } = createService({ payment: basePayment })
    assert.deepEqual(
      await service.receiveSepay('Apikey test-secret', { ...baseEvent, transferType: 'out' }),
      { success: true, received: true, processed: false, reason: 'not_incoming' },
    )
    assert.equal(statements.length, 0)
  }

  {
    const { service, statements } = createService({ payment: basePayment })
    assert.deepEqual(
      await service.receiveSepay('Apikey test-secret', { ...baseEvent, transferAmount: 124999 }),
      { success: true, received: true, processed: false, reason: 'amount_mismatch' },
    )
    assert.equal(hasWrite(statements), false)
  }

  {
    const { service, statements } = createService({ payment: { ...basePayment, is_expired: true } })
    assert.deepEqual(
      await service.receiveSepay('Apikey test-secret', baseEvent),
      { success: true, received: true, processed: false, reason: 'payment_expired' },
    )
    assert.equal(hasWrite(statements), false)
  }

  {
    const { service, statements } = createService({
      payment: basePayment,
      lockedPlan: [{ delivery_date: '2026-12-10' }],
    })
    assert.deepEqual(
      await service.receiveSepay('Apikey test-secret', baseEvent),
      { success: true, received: true, processed: false, reason: 'delivery_plan_locked' },
    )
    assert.equal(hasWrite(statements), false)
  }

  {
    const { service, statements } = createService({
      payment: basePayment,
      existingRef: [{ id: 'payment-other' }],
    })
    assert.deepEqual(
      await service.receiveSepay('Apikey test-secret', baseEvent),
      { success: true, received: true, processed: false, reason: 'duplicate_transaction_ref' },
    )
    assert.equal(hasWrite(statements), false)
  }

  {
    const { service, statements, sentEmails } = createService({
      payment: {
        ...basePayment,
        payment_status: 'PAID',
        transaction_ref: 'bank-ref-1',
        is_expired: true,
        order_status: 'CONFIRMED',
        order_code: 'EC-TEST-01',
        customer_email: 'buyer@example.test',
      },
    })
    assert.deepEqual(
      await service.receiveSepay('Apikey test-secret', baseEvent),
      { success: true, received: true, processed: false, duplicate: true },
    )
    assert.equal(hasWrite(statements), false)
    assert.equal(sentEmails.length, 0)
  }
})

test('password reset sends a fragment token, stores its digest and removes it if delivery fails', async t => {
  const {createHash} = require('node:crypto')
  const mail = require('nodemailer')
  const {PasswordService} = require('../dist/auth/password.service')
  const {MailService} = require('../dist/mail/mail.service')
  const config = {SMTP_HOST:'mail.example.test', MAIL_FROM:'reset@example.test', PUBLIC_API_URL:'https://example.test/api'}
  const saved = Object.fromEntries(Object.keys(config).map(key=>[key,process.env[key]]))
  Object.assign(process.env, config)
  t.after(() => {
    for (const [key,value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })
  let issued, discarded, message, fail = false
  t.mock.method(mail, 'createTransport', () => ({sendMail: async input => {
    message = input
    if (fail) throw new Error('test transport unavailable')
  }}))
  const service = new PasswordService(
    {
      issue:async (email,digest) => {issued = digest; return {rowCount:email==='customer@example.test'?1:0}},
      discard:async digest => {discarded = digest},
    },
    new MailService(),
  )
  const result = await service.request(' Customer@example.test ')
  assert.equal(result.email, 'customer@example.test')
  const token = message.text.match(/https:\/\/example\.test\/api\/auth\/reset-password#([0-9a-f]{64})$/)?.[1]
  assert.ok(token)
  assert.ok(message.html.includes(token))
  assert.equal(createHash('sha256').update(token).digest('hex'), issued)
  message = undefined
  const unknown = await service.request('unknown@example.test')
  assert.equal(unknown.message, result.message)
  assert.equal(message, undefined)
  fail = true
  await assert.rejects(service.request('customer@example.test'), error=>error.getStatus()===503)
  assert.equal(discarded, issued)
})

test('MailService configures Brevo STARTTLS, escapes HTML and never throws on best-effort payment mail', async t => {
  const nodemailer = require('nodemailer')
  const { MailService } = require('../dist/mail/mail.service')
  const keys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM']
  const saved = Object.fromEntries(keys.map(key => [key, process.env[key]]))
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  delete process.env.SMTP_HOST
  delete process.env.MAIL_FROM
  const service = new MailService()
  assert.equal(
    await service.sendPaymentConfirmed({
      to: 'buyer@example.test',
      customerName: '<b>Huy</b>',
      orderCode: 'EC-123',
      packageName: 'Gói LUNCH',
      amount: 375000,
      transactionRef: 'FT2600001',
    }),
    false,
  )

  process.env.SMTP_HOST = ' smtp-relay.brevo.com '
  process.env.SMTP_PORT = '587'
  process.env.SMTP_USER = 'login@smtp-brevo.com'
  process.env.SMTP_PASSWORD = 'xsmtpsib-test-key'
  process.env.MAIL_FROM = 'EatClean <sender@example.test>'

  let transportConfig, sentMessage, shouldFail = false
  t.mock.method(nodemailer, 'createTransport', cfg => {
    transportConfig = cfg
    return {
      sendMail: async msg => {
        sentMessage = msg
        if (shouldFail) throw new Error('brevo smtp timeout')
      },
    }
  })

  assert.equal(
    await service.sendPaymentConfirmed({
      to: 'buyer@example.test',
      customerName: '<script>alert(1)</script>',
      orderCode: 'EC-123',
      packageName: 'Gói LUNCH',
      amount: 375000,
      transactionRef: 'FT2600001',
    }),
    true,
  )
  assert.equal(transportConfig.host, 'smtp-relay.brevo.com')
  assert.equal(transportConfig.port, 587)
  assert.equal(transportConfig.secure, false)
  assert.equal(transportConfig.requireTLS, true)
  assert.deepEqual(transportConfig.auth, { user: 'login@smtp-brevo.com', pass: 'xsmtpsib-test-key' })
  assert.equal(sentMessage.from, 'EatClean <sender@example.test>')
  assert.ok(sentMessage.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.ok(sentMessage.html.includes('375.000 đ'))

  shouldFail = true
  assert.equal(
    await service.sendPaymentConfirmed({
      to: 'buyer@example.test',
      orderCode: 'EC-123',
      packageName: 'Gói LUNCH',
      amount: 375000,
      transactionRef: 'FT2600001',
    }),
    false,
  )
})

test('CSKH cannot create a refund until the support case has complete bank details', async () => {
  const { CareService } = require('../dist/admin/care.service')
  const createService = () => {
    const supportCase = {
      id: 'case-1',
      case_code: 'CS-case-1',
      case_type: 'DELIVERY_FAILED',
      order_id: 'order-1',
      order_code: 'EC-1',
      order_delivery_id: 'delivery-1',
      delivery_code: 'DL-1',
      delivery_date: '2026-12-17',
      reason_code: null,
      status: 'OPEN',
      description: 'Giao hàng thất bại',
      image_url: null,
      refund_bank_bin: null,
      refund_account_no: null,
      refund_account_name: null,
      handled_by_user_id: null,
      created_at: new Date().toISOString(),
      resolved_at: null,
      estimated_refund_amount: 100,
      items: [],
      refunds: [],
    }
    const account = {
      cases: [supportCase],
      orders: [{
        order: { id: 'order-1', order_code: 'EC-1', ship_to_name: 'Customer', ship_to_phone: '0900000000' },
        payment: { id: 'payment-1', status: 'PAID', amount: 100 },
        order_deliveries: [{ id: 'delivery-1', delivery_fee: 100 }],
      }],
    }
    const service = new CareService(
      { transaction: work => work({}) },
      {
        lockMatching: async () => account,
        save: async () => {},
      },
    )
    return { service, supportCase }
  }
  const principal = { id: 'cskh-1', role: 'CSKH' }

  {
    const { service, supportCase } = createService()
    await assert.rejects(
      service.resolve(principal, supportCase.id, {
        decision: 'ACCEPT_REFUND',
        delivery_failed_reason: 'CARRIER_FAULT',
      }),
      error => error.getStatus() === 400,
    )
    assert.equal(supportCase.refunds.length, 0)
  }

  {
    const { service, supportCase } = createService()
    const result = await service.resolve(principal, supportCase.id, {
      decision: 'ACCEPT_REFUND',
      delivery_failed_reason: 'CARRIER_FAULT',
      refund_bank_bin: '970436',
      refund_account_no: '123456789',
      refund_account_name: 'CUSTOMER',
    })
    assert.equal(result.refunds[0].status, 'PENDING')
    assert.equal(result.refunds[0].account_no, '123456789')
  }
})
