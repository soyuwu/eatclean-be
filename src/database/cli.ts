import source from './data-source'
import { requireIsolatedDatabase } from './isolation'
import { seed } from './seed'

async function main() {
  const command = process.argv[2]
  await source.initialize()
  try {
    if (command === 'migrate') await source.runMigrations()
    else if (command === 'revert') {
      await requireIsolatedDatabase(source.manager)
      await source.undoLastMigration()
    } else if (command === 'seed') {
      const date = process.env.SEED_DATE
      const anchor = date ? new Date(date + 'T12:00:00') : new Date()
      if (
        !Number.isFinite(anchor.getTime()) ||
        (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || anchor.getDate() !== Number(date.slice(8))))
      )
        throw new Error('Invalid SEED_DATE')
      const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase()
      const password = process.env.SEED_ADMIN_PASSWORD
      if (Boolean(email) !== Boolean(password)) throw new Error('Supply both development admin credentials')
      const isProduction = process.env.NODE_ENV === 'production'
      await seed(
        source,
        anchor,
        email && password ? { email, password } : undefined,
        { includeSampleRecipes: !isProduction },
      )
    } else throw new Error('Expected migrate, revert or seed')
    console.log(command, 'completed')
  } finally {
    await source.destroy()
  }
}
main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
