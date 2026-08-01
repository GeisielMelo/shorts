import {
  INestApplication,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common'
import { PrismaClient } from './generated/client'
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3'

const DEFAULT_SQLITE_URL = 'file:./src/database/data/scrolling-down.db'

@Injectable()
export class PrismaClientService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    // `||` (not `??`) so a present-but-empty DATABASE_URL (e.g. `DATABASE_URL=`
    // in an env file) falls back to the default instead of handing the adapter
    // an empty string, which better-sqlite3 would open as a throwaway temp DB.
    super({
      adapter: new PrismaBetterSqlite3({
        url: process.env.DATABASE_URL?.trim() || DEFAULT_SQLITE_URL,
      }),
    })
  }

  async onModuleInit() {
    await this.$connect()
    // SQLite tuning applied per connection: WAL raises read/write concurrency,
    // and foreign_keys must be turned on explicitly for onDelete: Cascade and
    // referential integrity to be enforced (better-sqlite3 defaults it off).
    await this.$queryRawUnsafe('PRAGMA journal_mode = WAL;')
    await this.$queryRawUnsafe('PRAGMA foreign_keys = ON;')
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }

  async enableShutdownHooks(app: INestApplication) {
    process.on('SIGINT', async () => {
      await app.close()
    })
  }
}
