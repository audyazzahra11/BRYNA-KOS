import dotenv from 'dotenv';
import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { kosData } from '../data/kosData.js';
import { rooms, roomTypes } from './schema.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      [
        'DATABASE_URL belum diatur di .env.local.',
        'Ambil Postgres Connection String (Session Pooler atau Direct Connection, port 5432) dari:',
        'Supabase Dashboard -> Project Settings / Connect -> Connection string -> URI.',
        'Lalu tambahkan ke .env.local: DATABASE_URL="postgresql://..."',
      ].join('\n'),
    );
  }
  return url;
}

export async function syncGrantsAndSeed() {
  const databaseUrl = getDatabaseUrl();
  const client = postgres(databaseUrl, { prepare: false, max: 1 });
  const db = drizzle(client);

  try {
    // Ensure Supabase Data API roles can read public room tables (RLS still enforces row access).
    await db.execute(sql`GRANT USAGE ON SCHEMA public TO anon, authenticated`);
    await db.execute(
      sql`GRANT SELECT ON TABLE public.room_types, public.rooms TO anon, authenticated`,
    );

    // Ensure public-read RLS policies have USING (true) (drizzle-kit push may omit USING on creation).
    await db.execute(
      sql`ALTER POLICY "room_types_public_read" ON "public"."room_types" USING (true)`,
    );
    await db.execute(
      sql`ALTER POLICY "rooms_public_read" ON "public"."rooms" USING (true)`,
    );

    const { room } = kosData;
    const annualPrice = Number(room.price.replace(/\D/g, '')) || 10000000;

    await db
      .insert(roomTypes)
      .values({
        slug: 'reguler',
        name: room.type,
        heading: room.heading,
        subheading: room.subheading,
        annualPrice,
        priceDisplay: room.price,
        period: room.period,
        totalRooms: room.totalRooms,
        statusLabel: room.statusLabel,
        ctaLabel: room.ctaLabel,
        facilities: room.facilities,
        photos: room.photos,
      })
      .onConflictDoNothing({ target: roomTypes.slug });

    const [regulerType] = await db
      .select({ id: roomTypes.id, totalRooms: roomTypes.totalRooms })
      .from(roomTypes)
      .where(eq(roomTypes.slug, 'reguler'))
      .limit(1);

    if (!regulerType) {
      throw new Error('Gagal menemukan tipe kamar "reguler" setelah proses seed.');
    }

    const existingRooms = await db
      .select({ id: rooms.id })
      .from(rooms)
      .where(eq(rooms.roomTypeId, regulerType.id))
      .limit(1);

    if (existingRooms.length === 0) {
      const total = regulerType.totalRooms || 8;
      const defaultStatus = room.isFull ? 'occupied' : 'available';
      const initialRooms = Array.from({ length: total }, (_, index) => {
        const number = String(index + 1).padStart(2, '0');
        return {
          roomTypeId: regulerType.id,
          roomNumber: number,
          floor: index < 4 ? 1 : 2,
          status: defaultStatus as 'available' | 'occupied' | 'maintenance',
          notes: null,
        };
      });

      await db
        .insert(rooms)
        .values(initialRooms)
        .onConflictDoNothing({ target: rooms.roomNumber });
    }

    console.log('✓ Hak akses Data API & data awal kamar berhasil disinkronkan.');
  } finally {
    await client.end();
  }
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('src/db/sync.ts');

if (isDirectExecution) {
  syncGrantsAndSeed().catch((err) => {
    console.error('Gagal menyinkronkan seed database:', err);
    process.exit(1);
  });
}
