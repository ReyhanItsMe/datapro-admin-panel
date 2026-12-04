export interface ColumnMeta {
  name: string
  dataType: string
  nullable: boolean
  defaultValue: string
  key: 'PK' | 'FK' | 'UK' | null
  comment: string
}

export interface IndexMeta {
  name: string
  columns: string
  type: 'BTREE' | 'HASH' | 'UNIQUE'
  unique: boolean
}

export interface ForeignKeyMeta {
  name: string
  column: string
  referencesTable: string
  referencesColumn: string
  onDelete: string
}

export interface TableSchemaMeta {
  id: string
  tableName: string
  database: string
  connection: string
  engine: string
  rowCount: number
  sizeLabel: string
  collation: string
  columns: ColumnMeta[]
  indexes: IndexMeta[]
  foreignKeys: ForeignKeyMeta[]
  sampleRows: Record<string, string | number | boolean | null>[]
}

export const MOCK_TABLE_SCHEMAS: TableSchemaMeta[] = [
  {
    id: 'users',
    tableName: 'users',
    database: 'datapro_core',
    connection: 'Local PostgreSQL',
    engine: 'PostgreSQL 16',
    rowCount: 1240,
    sizeLabel: '248 KB',
    collation: 'en_US.UTF-8',
    columns: [
      {
        name: 'id',
        dataType: 'uuid',
        nullable: false,
        defaultValue: 'gen_random_uuid()',
        key: 'PK',
        comment: 'Primary identifier pengguna',
      },
      {
        name: 'username',
        dataType: 'varchar(64)',
        nullable: false,
        defaultValue: '-',
        key: 'UK',
        comment: 'Username login unik',
      },
      {
        name: 'email',
        dataType: 'varchar(120)',
        nullable: false,
        defaultValue: '-',
        key: 'UK',
        comment: 'Email utama akun',
      },
      {
        name: 'role',
        dataType: 'varchar(32)',
        nullable: false,
        defaultValue: "'viewer'",
        key: null,
        comment: 'Peran otorisasi (admin/editor/viewer)',
      },
      {
        name: 'is_active',
        dataType: 'boolean',
        nullable: false,
        defaultValue: 'true',
        key: null,
        comment: 'Status aktif akun',
      },
      {
        name: 'created_at',
        dataType: 'timestamptz',
        nullable: false,
        defaultValue: 'now()',
        key: null,
        comment: 'Waktu pembuatan record',
      },
    ],
    indexes: [
      { name: 'users_pkey', columns: 'id', type: 'UNIQUE', unique: true },
      {
        name: 'users_username_idx',
        columns: 'username',
        type: 'UNIQUE',
        unique: true,
      },
      { name: 'users_role_idx', columns: 'role', type: 'BTREE', unique: false },
    ],
    foreignKeys: [],
    sampleRows: [
      {
        id: 'usr-001',
        username: 'raka.pratama',
        email: 'raka@datapro.local',
        role: 'admin',
        is_active: true,
        created_at: '2026-11-10 08:15:00',
      },
      {
        id: 'usr-002',
        username: 'dina.larasati',
        email: 'dina@datapro.local',
        role: 'editor',
        is_active: true,
        created_at: '2026-11-14 10:22:10',
      },
      {
        id: 'usr-003',
        username: 'fajar.nugroho',
        email: 'fajar@datapro.local',
        role: 'viewer',
        is_active: true,
        created_at: '2026-11-19 14:40:05',
      },
      {
        id: 'usr-004',
        username: 'rizky.hidayat',
        email: 'rizky@datapro.local',
        role: 'viewer',
        is_active: false,
        created_at: '2026-11-22 09:05:31',
      },
      {
        id: 'usr-005',
        username: 'nadia.putri',
        email: 'nadia@datapro.local',
        role: 'editor',
        is_active: true,
        created_at: '2026-11-28 16:48:19',
      },
      {
        id: 'usr-006',
        username: 'bagas.santoso',
        email: 'bagas@datapro.local',
        role: 'viewer',
        is_active: true,
        created_at: '2026-12-01 11:12:44',
      },
    ],
  },
  {
    id: 'orders',
    tableName: 'orders',
    database: 'ecommerce_id',
    connection: 'Local MySQL 8',
    engine: 'InnoDB',
    rowCount: 12480,
    sizeLabel: '2.4 MB',
    collation: 'utf8mb4_unicode_ci',
    columns: [
      {
        name: 'id',
        dataType: 'varchar(24)',
        nullable: false,
        defaultValue: '-',
        key: 'PK',
        comment: 'Nomor invoice / order',
      },
      {
        name: 'customer_id',
        dataType: 'bigint unsigned',
        nullable: false,
        defaultValue: '-',
        key: 'FK',
        comment: 'Relasi ke tabel customers',
      },
      {
        name: 'customer_name',
        dataType: 'varchar(120)',
        nullable: false,
        defaultValue: '-',
        key: null,
        comment: 'Nama pelanggan snapshot',
      },
      {
        name: 'package_name',
        dataType: 'varchar(64)',
        nullable: false,
        defaultValue: '-',
        key: null,
        comment: 'Paket langganan',
      },
      {
        name: 'total_idr',
        dataType: 'int',
        nullable: false,
        defaultValue: '0',
        key: null,
        comment: 'Total transaksi dalam IDR',
      },
      {
        name: 'status',
        dataType: 'varchar(24)',
        nullable: false,
        defaultValue: "'paid'",
        key: null,
        comment: 'Status pembayaran',
      },
    ],
    indexes: [
      { name: 'PRIMARY', columns: 'id', type: 'UNIQUE', unique: true },
      {
        name: 'orders_customer_idx',
        columns: 'customer_id',
        type: 'BTREE',
        unique: false,
      },
      {
        name: 'orders_status_idx',
        columns: 'status',
        type: 'BTREE',
        unique: false,
      },
    ],
    foreignKeys: [
      {
        name: 'fk_orders_customer',
        column: 'customer_id',
        referencesTable: 'customers',
        referencesColumn: 'id',
        onDelete: 'RESTRICT',
      },
    ],
    sampleRows: [
      {
        id: 'ORD-2408',
        customer_id: 101,
        customer_name: 'Dina Larasati',
        package_name: 'Bisnis Pro',
        total_idr: 2450000,
        status: 'paid',
      },
      {
        id: 'ORD-2407',
        customer_id: 102,
        customer_name: 'PT Maju Bersama',
        package_name: 'Enterprise',
        total_idr: 8900000,
        status: 'paid',
      },
      {
        id: 'ORD-2406',
        customer_id: 103,
        customer_name: 'Fajar Nugroho',
        package_name: 'Starter',
        total_idr: 490000,
        status: 'paid',
      },
      {
        id: 'ORD-2405',
        customer_id: 104,
        customer_name: 'Kopi Senja ID',
        package_name: 'Bisnis Pro',
        total_idr: 2450000,
        status: 'pending',
      },
      {
        id: 'ORD-2404',
        customer_id: 105,
        customer_name: 'Rizky Hidayat',
        package_name: 'Starter',
        total_idr: 490000,
        status: 'paid',
      },
    ],
  },
  {
    id: 'connections',
    tableName: 'connections',
    database: 'datapro_core',
    connection: 'Local PostgreSQL',
    engine: 'PostgreSQL 16',
    rowCount: 14,
    sizeLabel: '48 KB',
    collation: 'en_US.UTF-8',
    columns: [
      {
        name: 'id',
        dataType: 'varchar(32)',
        nullable: false,
        defaultValue: '-',
        key: 'PK',
        comment: 'ID profil koneksi',
      },
      {
        name: 'label',
        dataType: 'varchar(80)',
        nullable: false,
        defaultValue: '-',
        key: null,
        comment: 'Nama koneksi di UI',
      },
      {
        name: 'adapter',
        dataType: 'varchar(24)',
        nullable: false,
        defaultValue: '-',
        key: null,
        comment: 'Tipe driver adapter',
      },
      {
        name: 'host',
        dataType: 'varchar(120)',
        nullable: false,
        defaultValue: "'127.0.0.1'",
        key: null,
        comment: 'Alamat host database',
      },
      {
        name: 'ssl_enabled',
        dataType: 'boolean',
        nullable: false,
        defaultValue: 'false',
        key: null,
        comment: 'Flag TLS/SSL aktif',
      },
    ],
    indexes: [
      { name: 'connections_pkey', columns: 'id', type: 'UNIQUE', unique: true },
    ],
    foreignKeys: [],
    sampleRows: [
      {
        id: 'conn-pg',
        label: 'Local PostgreSQL',
        adapter: 'postgresql',
        host: '127.0.0.1',
        ssl_enabled: false,
      },
      {
        id: 'conn-mysql',
        label: 'Local MySQL 8',
        adapter: 'mysql',
        host: '127.0.0.1',
        ssl_enabled: false,
      },
      {
        id: 'conn-maria',
        label: 'MariaDB Dev',
        adapter: 'mariadb',
        host: '127.0.0.1',
        ssl_enabled: true,
      },
      {
        id: 'conn-sqlite',
        label: 'App Local SQLite',
        adapter: 'sqlite',
        host: 'localhost',
        ssl_enabled: false,
      },
    ],
  },
]
