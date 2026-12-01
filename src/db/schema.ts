import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { anonRole, authenticatedRole } from 'drizzle-orm/supabase';

export type RoomPhoto = {
  id: string;
  label: string;
  src: string;
  alt: string;
};

export type RoomStatus = 'available' | 'occupied' | 'maintenance';

export const roomTypes = pgTable(
  'room_types',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    heading: text('heading').notNull(),
    subheading: text('subheading').notNull(),
    annualPrice: bigint('annual_price', { mode: 'number' }).notNull(),
    priceDisplay: text('price_display').notNull(),
    period: text('period').notNull(),
    totalRooms: integer('total_rooms').notNull(),
    statusLabel: text('status_label'),
    ctaLabel: text('cta_label').notNull(),
    facilities: jsonb('facilities').$type<string[]>().notNull(),
    photos: jsonb('photos').$type<RoomPhoto[]>().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  () => [
    pgPolicy('room_types_public_read', {
      for: 'select',
      to: [anonRole, authenticatedRole],
      using: sql`true`,
    }),
  ],
).enableRLS();

export const rooms = pgTable(
  'rooms',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    roomTypeId: bigint('room_type_id', { mode: 'number' })
      .notNull()
      .references(() => roomTypes.id, { onDelete: 'cascade' }),
    roomNumber: text('room_number').notNull().unique(),
    floor: integer('floor').notNull(),
    status: text('status').$type<RoomStatus>().notNull().default('occupied'),
    notes: text('notes'),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('rooms_room_type_id_idx').on(table.roomTypeId),
    index('rooms_status_idx').on(table.status),
    check(
      'rooms_status_check',
      sql`${table.status} in ('available', 'occupied', 'maintenance')`,
    ),
    pgPolicy('rooms_public_read', {
      for: 'select',
      to: [anonRole, authenticatedRole],
      using: sql`true`,
    }),
  ],
).enableRLS();
