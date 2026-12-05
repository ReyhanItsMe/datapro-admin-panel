export type DbEngineType =
  | 'postgresql'
  | 'mysql'
  | 'mariadb'
  | 'sqlite'
  | 'mongodb'
  | 'redis'

export interface DbObjectItem {
  id: string
  name: string
  kind: 'table' | 'view' | 'collection' | 'key'
  rows?: string
}

export interface DbSchemaDatabase {
  id: string
  name: string
  tables: DbObjectItem[]
  views: DbObjectItem[]
}

export interface DbConnectionNode {
  id: string
  name: string
  engine: DbEngineType
  host: string
  status: 'online' | 'idle'
  databases: DbSchemaDatabase[]
}

export const MOCK_DATABASE_TREE: DbConnectionNode[] = [
  {
    id: 'conn-pg',
    name: 'Local PostgreSQL',
    engine: 'postgresql',
    host: '127.0.0.1:5432',
    status: 'online',
    databases: [
      {
        id: 'pg-datapro_core',
        name: 'datapro_core',
        tables: [
          {
            id: 'pg-datapro_core-users',
            name: 'users',
            kind: 'table',
            rows: '1.2k',
          },
          {
            id: 'pg-datapro_core-connections',
            name: 'connections',
            kind: 'table',
            rows: '14',
          },
          {
            id: 'pg-datapro_core-query_history',
            name: 'query_history',
            kind: 'table',
            rows: '4.8k',
          },
          {
            id: 'pg-datapro_core-audit_logs',
            name: 'audit_logs',
            kind: 'table',
            rows: '9.1k',
          },
        ],
        views: [
          {
            id: 'pg-datapro_core-v_active_sessions',
            name: 'v_active_sessions',
            kind: 'view',
          },
        ],
      },
      {
        id: 'pg-analytics_prod',
        name: 'analytics_prod',
        tables: [
          {
            id: 'pg-analytics_prod-daily_metrics',
            name: 'daily_metrics',
            kind: 'table',
            rows: '365',
          },
          {
            id: 'pg-analytics_prod-events',
            name: 'events',
            kind: 'table',
            rows: '82k',
          },
        ],
        views: [],
      },
    ],
  },
  {
    id: 'conn-mysql',
    name: 'Local MySQL 8',
    engine: 'mysql',
    host: '127.0.0.1:3306',
    status: 'online',
    databases: [
      {
        id: 'mysql-ecommerce_id',
        name: 'ecommerce_id',
        tables: [
          {
            id: 'mysql-ecommerce_id-orders',
            name: 'orders',
            kind: 'table',
            rows: '12.4k',
          },
          {
            id: 'mysql-ecommerce_id-order_items',
            name: 'order_items',
            kind: 'table',
            rows: '34.9k',
          },
          {
            id: 'mysql-ecommerce_id-customers',
            name: 'customers',
            kind: 'table',
            rows: '4.8k',
          },
          {
            id: 'mysql-ecommerce_id-products',
            name: 'products',
            kind: 'table',
            rows: '620',
          },
        ],
        views: [
          {
            id: 'mysql-ecommerce_id-v_monthly_revenue',
            name: 'v_monthly_revenue',
            kind: 'view',
          },
        ],
      },
      {
        id: 'mysql-cms_blog',
        name: 'cms_blog',
        tables: [
          {
            id: 'mysql-cms_blog-posts',
            name: 'posts',
            kind: 'table',
            rows: '218',
          },
          {
            id: 'mysql-cms_blog-categories',
            name: 'categories',
            kind: 'table',
            rows: '16',
          },
        ],
        views: [],
      },
    ],
  },
  {
    id: 'conn-maria',
    name: 'MariaDB Dev',
    engine: 'mariadb',
    host: '127.0.0.1:3307',
    status: 'idle',
    databases: [
      {
        id: 'maria-inventory_dev',
        name: 'inventory_dev',
        tables: [
          {
            id: 'maria-inventory_dev-warehouses',
            name: 'warehouses',
            kind: 'table',
            rows: '8',
          },
          {
            id: 'maria-inventory_dev-stock_movements',
            name: 'stock_movements',
            kind: 'table',
            rows: '3.2k',
          },
          {
            id: 'maria-inventory_dev-suppliers',
            name: 'suppliers',
            kind: 'table',
            rows: '45',
          },
        ],
        views: [],
      },
    ],
  },
  {
    id: 'conn-sqlite',
    name: 'App Local SQLite',
    engine: 'sqlite',
    host: 'storage/app.sqlite',
    status: 'online',
    databases: [
      {
        id: 'sqlite-main',
        name: 'main',
        tables: [
          {
            id: 'sqlite-main-app_settings',
            name: 'app_settings',
            kind: 'table',
            rows: '22',
          },
          {
            id: 'sqlite-main-saved_queries',
            name: 'saved_queries',
            kind: 'table',
            rows: '39',
          },
        ],
        views: [],
      },
    ],
  },
  {
    id: 'conn-mongo',
    name: 'Local MongoDB',
    engine: 'mongodb',
    host: '127.0.0.1:27017',
    status: 'online',
    databases: [
      {
        id: 'mongo-analytics_db',
        name: 'analytics_db',
        tables: [
          {
            id: 'mongo-analytics_db-events',
            name: 'events',
            kind: 'collection',
            rows: '18.4k',
          },
          {
            id: 'mongo-analytics_db-user_sessions',
            name: 'user_sessions',
            kind: 'collection',
            rows: '1.9k',
          },
        ],
        views: [],
      },
    ],
  },
  {
    id: 'conn-redis',
    name: 'Local Redis Cache',
    engine: 'redis',
    host: '127.0.0.1:6379',
    status: 'online',
    databases: [
      {
        id: 'redis-db0',
        name: 'db0',
        tables: [
          {
            id: 'redis-db0-session:admin',
            name: 'session:admin',
            kind: 'key',
            rows: 'HASH',
          },
          {
            id: 'redis-db0-cache:dashboard:stats',
            name: 'cache:dashboard:stats',
            kind: 'key',
            rows: 'STRING',
          },
          {
            id: 'redis-db0-rate_limit:127.0.0.1',
            name: 'rate_limit:127.0.0.1',
            kind: 'key',
            rows: 'STRING',
          },
          {
            id: 'redis-db0-queue:jobs:pending',
            name: 'queue:jobs:pending',
            kind: 'key',
            rows: 'LIST',
          },
        ],
        views: [],
      },
    ],
  },
]
