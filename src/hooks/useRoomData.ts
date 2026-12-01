import { useEffect, useState } from 'react';
import { kosData } from '../data/kosData.js';
import type { RoomPhoto, RoomStatus } from '../db/schema.js';
import { supabase } from '../utils/supabase/client.js';

export interface RoomUnit {
  id: number;
  roomNumber: string;
  floor: number;
  status: RoomStatus;
  notes: string | null;
}

export interface RoomSummary {
  heading: string;
  subheading: string;
  type: string;
  price: string;
  period: string;
  totalRooms: number;
  isFull: boolean;
  statusLabel: string;
  ctaLabel: string;
  image: {
    src: string;
    alt: string;
    caption: string;
  };
  photos: RoomPhoto[];
  facilities: string[];
}

export interface RoomDataState {
  room: RoomSummary;
  rooms: RoomUnit[];
  availableCount: number;
  loading: boolean;
  source: 'fallback' | 'supabase';
}

function buildFallbackRooms(): RoomUnit[] {
  const total = kosData.room.totalRooms || 8;
  const status: RoomStatus = kosData.room.isFull ? 'occupied' : 'available';

  return Array.from({ length: total }, (_, index) => ({
    id: index + 1,
    roomNumber: String(index + 1).padStart(2, '0'),
    floor: index < 4 ? 1 : 2,
    status,
    notes: null,
  }));
}

const FALLBACK_STATE: RoomDataState = {
  room: kosData.room,
  rooms: buildFallbackRooms(),
  availableCount: kosData.room.isFull ? 0 : kosData.room.totalRooms,
  loading: false,
  source: 'fallback',
};

let cachedResult: RoomDataState | null = null;
let inFlightRequest: Promise<RoomDataState> | null = null;

async function fetchRoomDataFromSupabase(): Promise<RoomDataState> {
  if (!supabase) {
    return FALLBACK_STATE;
  }

  try {
    const [typeRes, roomsRes] = await Promise.all([
      supabase
        .from('room_types')
        .select(
          'id, slug, name, heading, subheading, annual_price, price_display, period, total_rooms, status_label, cta_label, facilities, photos',
        )
        .eq('slug', 'reguler')
        .maybeSingle(),
      supabase
        .from('rooms')
        .select('id, room_number, floor, status, notes')
        .order('room_number', { ascending: true }),
    ]);

    if (typeRes.error || roomsRes.error || (!typeRes.data && (!roomsRes.data || roomsRes.data.length === 0))) {
      return FALLBACK_STATE;
    }

    const typeRow = typeRes.data;
    const mappedRooms: RoomUnit[] =
      roomsRes.data && roomsRes.data.length > 0
        ? roomsRes.data.map((row) => ({
            id: row.id,
            roomNumber: row.room_number,
            floor: row.floor,
            status: row.status as RoomStatus,
            notes: row.notes,
          }))
        : buildFallbackRooms();

    const totalRooms =
      typeRow?.total_rooms ?? (mappedRooms.length || kosData.room.totalRooms);
    const availableCount = mappedRooms.filter(
      (item) => item.status === 'available',
    ).length;
    const isFull = mappedRooms.length > 0 ? availableCount === 0 : kosData.room.isFull;

    const statusLabel = isFull
      ? typeRow?.status_label || kosData.room.statusLabel
      : `TERSEDIA — ${availableCount} dari ${totalRooms} kamar siap dihuni.`;

    const price =
      typeRow?.price_display ||
      (typeRow?.annual_price
        ? `Rp${Number(typeRow.annual_price).toLocaleString('id-ID')}`
        : kosData.room.price);

    return {
      room: {
        heading: typeRow?.heading || kosData.room.heading,
        subheading: typeRow?.subheading || kosData.room.subheading,
        type: typeRow?.name || kosData.room.type,
        price,
        period: typeRow?.period || kosData.room.period,
        totalRooms,
        isFull,
        statusLabel,
        ctaLabel: typeRow?.cta_label || kosData.room.ctaLabel,
        image: kosData.room.image,
        photos:
          Array.isArray(typeRow?.photos) && typeRow.photos.length > 0
            ? (typeRow.photos as RoomPhoto[])
            : kosData.room.photos,
        facilities:
          Array.isArray(typeRow?.facilities) && typeRow.facilities.length > 0
            ? (typeRow.facilities as string[])
            : kosData.room.facilities,
      },
      rooms: mappedRooms,
      availableCount,
      loading: false,
      source: 'supabase',
    };
  } catch {
    return FALLBACK_STATE;
  }
}

export function useRoomData(): RoomDataState {
  const [state, setState] = useState<RoomDataState>(() =>
    cachedResult
      ? cachedResult
      : {
          ...FALLBACK_STATE,
          loading: Boolean(supabase),
        },
  );

  useEffect(() => {
    if (!supabase || cachedResult) {
      return undefined;
    }

    let active = true;
    if (!inFlightRequest) {
      inFlightRequest = fetchRoomDataFromSupabase().then((result) => {
        cachedResult = result;
        inFlightRequest = null;
        return result;
      });
    }

    inFlightRequest.then((result) => {
      if (active) {
        setState(result);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  return state;
}
