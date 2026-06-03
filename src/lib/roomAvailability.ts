export type RoomAvailability = {
  totalRooms: number;
  availableRooms: number;
  bookedRooms: number;
};

export type RoomTypeAvailability = {
  id: string;
  totalRooms: number;
  availableRooms: number;
  bookedRooms: number;
};

export function getRoomAvailability(availableInput: number, totalInput: number): RoomAvailability {
  const totalRooms = Math.max(0, Number(totalInput) || 0);
  const availableRoomsRaw = Math.max(0, Number(availableInput) || 0);
  const availableRooms = totalRooms > 0 ? Math.min(totalRooms, availableRoomsRaw) : 0;
  const bookedRooms = Math.max(0, totalRooms - availableRooms);

  return {
    totalRooms,
    availableRooms,
    bookedRooms,
  };
}

export function distributeAvailabilityByRoomType(
  rooms: Array<{ id: string; totalRooms: number }>,
  listingAvailableInput: number,
  listingTotalInput?: number
): RoomTypeAvailability[] {
  const normalizedRooms = rooms.map((room) => ({
    id: room.id,
    totalRooms: Math.max(0, Number(room.totalRooms) || 0),
  }));
  const totalFromRooms = normalizedRooms.reduce((sum, room) => sum + room.totalRooms, 0);
  const listingTotal = Math.max(0, Number(listingTotalInput) || totalFromRooms);
  const availability = getRoomAvailability(listingAvailableInput, listingTotal || totalFromRooms);
  const availableToAssign = Math.min(availability.availableRooms, totalFromRooms);

  if (totalFromRooms <= 0) {
    return normalizedRooms.map((room) => ({
      id: room.id,
      totalRooms: room.totalRooms,
      availableRooms: 0,
      bookedRooms: room.totalRooms,
    }));
  }

  const rawShares = normalizedRooms.map((room) => ({
    id: room.id,
    totalRooms: room.totalRooms,
    raw: (room.totalRooms / totalFromRooms) * availableToAssign,
  }));

  const baseShares = rawShares.map((share) => ({
    ...share,
    availableRooms: Math.floor(share.raw),
    remainder: share.raw - Math.floor(share.raw),
  }));

  let assigned = baseShares.reduce((sum, room) => sum + room.availableRooms, 0);
  let remaining = availableToAssign - assigned;

  const sortedByRemainder = [...baseShares].sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder - a.remainder;
    }
    return b.totalRooms - a.totalRooms;
  });

  let cursor = 0;
  while (remaining > 0 && sortedByRemainder.length > 0) {
    const target = sortedByRemainder[cursor % sortedByRemainder.length];
    const found = baseShares.find((room) => room.id === target.id);
    if (found && found.availableRooms < found.totalRooms) {
      found.availableRooms += 1;
      remaining -= 1;
    }
    cursor += 1;
    if (cursor > sortedByRemainder.length * 4) {
      break;
    }
  }

  return baseShares.map((room) => {
    const availableRooms = Math.min(room.totalRooms, Math.max(0, room.availableRooms));
    const bookedRooms = Math.max(0, room.totalRooms - availableRooms);
    return {
      id: room.id,
      totalRooms: room.totalRooms,
      availableRooms,
      bookedRooms,
    };
  });
}
