'use client';

import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  Plus,
  Trash2,
  Camera,
  ChevronRight,
  ChevronLeft,
  Wifi,
  Zap,
  Wind,
  Shield,
  Tv,
  Droplets,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  AMENITY_PRESET_OPTIONS,
  ROOM_TYPE_OPTIONS,
  PRICE_PERIOD_OPTIONS,
  DEFAULT_PRICE_PERIOD,
  normalizePricePeriod,
} from '@/lib/listingOptions';

const amenityIconByName: Record<string, React.ElementType> = {
  WiFi: Wifi,
  Generator: Zap,
  'A/C': Wind,
  Security: Shield,
  TV: Tv,
  'Running Water': Droplets,
};

type RoomType = {
  id: string;
  type: string;
  price: string;
  period: string;
  capacity: number;
  totalRooms: number;
  amenities: string[];
  photos: string[];
};

interface Props {
  data: RoomType[];
  onUpdate: (vals: RoomType[]) => void;
  onNext: () => void;
  onBack: () => void;
}

function RoomCard({
  room,
  idx,
  availableRoomTypes,
  onUpdate,
  onRemove,
}: {
  room: RoomType;
  idx: number;
  availableRoomTypes: string[];
  onUpdate: (r: RoomType) => void;
  onRemove: () => void;
}) {
  const [customAmenity, setCustomAmenity] = useState('');
  const amenityOptions = useMemo(() => {
    const selectedCustomAmenities = room.amenities.filter(
      (amenity) => !AMENITY_PRESET_OPTIONS.includes(amenity as (typeof AMENITY_PRESET_OPTIONS)[number])
    );
    return [...AMENITY_PRESET_OPTIONS, ...selectedCustomAmenities];
  }, [room.amenities]);

  const toggleAmenity = (label: string) => {
    const has = room.amenities.includes(label);
    onUpdate({
      ...room,
      amenities: has ? room.amenities.filter((item) => item !== label) : [...room.amenities, label],
    });
  };

  const addCustomAmenity = () => {
    const trimmed = customAmenity.trim();
    if (!trimmed) {
      return;
    }

    if (room.amenities.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setCustomAmenity('');
      return;
    }

    onUpdate({
      ...room,
      amenities: [...room.amenities, trimmed],
    });
    setCustomAmenity('');
  };

  const removeRoomPhoto = (photoIndex: number) => {
    onUpdate({
      ...room,
      photos: room.photos.filter((_, index) => index !== photoIndex),
    });
  };

  const handleRoomPhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) {
      return;
    }

    Promise.all(
      files
        .filter((file) => file.type.startsWith('image/') && file.size <= 6 * 1024 * 1024)
        .map(
          (file) =>
            new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
              reader.readAsDataURL(file);
            })
        )
    ).then((uploadedPhotos) => {
      onUpdate({
        ...room,
        photos: [...room.photos, ...uploadedPhotos.filter(Boolean)],
      });
    });

    event.target.value = '';
  };

  return (
    <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 gradient-primary rounded-lg flex items-center justify-center text-white text-sm font-bold">
            {idx + 1}
          </div>
          <span className="font-display text-sm font-bold text-slate-800">Room Detail {idx + 1}</span>
        </div>
        <button
          type="button"
          onClick={onRemove}
          className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 hover:text-red-600 transition-colors"
          title="Remove this room type"
        >
          <Trash2 size={15} />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="label-text text-xs">Room Type</label>
          <select
            value={room.type}
            onChange={(event) => onUpdate({ ...room, type: event.target.value })}
            className="input-field text-sm"
          >
            <option value="">Select type...</option>
            {availableRoomTypes.map((roomType) => (
              <option key={`rt-opt-${roomType}-${idx}`} value={roomType}>
                {roomType}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label-text text-xs">Pricing Period</label>
          <select
            value={room.period}
            onChange={(event) => onUpdate({ ...room, period: normalizePricePeriod(event.target.value) })}
            className="input-field text-sm"
          >
            {PRICE_PERIOD_OPTIONS.map((period) => (
              <option key={`${room.id}-period-${period}`} value={period}>
                {period}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label-text text-xs">Price (GHS)</label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">GHS</span>
            <input
              type="number"
              placeholder="e.g. 650"
              value={room.price}
              onChange={(event) => onUpdate({ ...room, price: event.target.value })}
              className="input-field pl-12 text-sm tabular-nums"
              min="0"
            />
          </div>
        </div>

        <div>
          <label className="label-text text-xs">Number of Rooms</label>
          <input
            type="number"
            placeholder="e.g. 12"
            value={room.totalRooms || ''}
            onChange={(event) => onUpdate({ ...room, totalRooms: parseInt(event.target.value, 10) || 0 })}
            className="input-field text-sm tabular-nums"
            min="0"
          />
        </div>
      </div>

      <div>
        <label className="label-text text-xs mb-2 block">Room Amenities</label>
        <div className="flex flex-wrap gap-2">
          {amenityOptions.map((amenity) => {
            const checked = room.amenities.includes(amenity);
            const AmenityIcon = amenityIconByName[amenity];
            return (
              <button
                key={`${room.id}-${amenity}`}
                type="button"
                onClick={() => toggleAmenity(amenity)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                  checked
                    ? 'gradient-primary text-white border-transparent'
                    : 'border-slate-200 text-slate-600 hover:border-violet-300 bg-white'
                }`}
              >
                {AmenityIcon ? <AmenityIcon size={12} /> : null}
                {amenity}
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex gap-2">
          <input
            type="text"
            value={customAmenity}
            onChange={(event) => setCustomAmenity(event.target.value)}
            placeholder="Other amenity"
            className="input-field text-sm"
          />
          <button
            type="button"
            onClick={addCustomAmenity}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
          >
            Add
          </button>
        </div>

        <div className="mt-3">
          <label className="label-text text-xs mb-2 block">Room Type Photos</label>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {room.photos.map((photo, photoIndex) => (
              <div
                key={`${room.id}-photo-${photoIndex}`}
                className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100"
              >
                <img src={photo} alt={`${room.type || 'Room'} photo ${photoIndex + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeRoomPhoto(photoIndex)}
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/90 text-slate-600 hover:text-red-600 flex items-center justify-center border border-slate-200"
                  aria-label="Remove room photo"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
            <label className="aspect-square rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors flex items-center justify-center cursor-pointer">
              <Camera size={16} className="text-slate-500" />
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleRoomPhotoUpload}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StepRoomTypes({
  data,
  onUpdate,
  onNext,
  onBack,
}: Props) {
  const [rooms, setRooms] = useState<RoomType[]>(
    data.length > 0
      ? data.map((room) => ({
          ...room,
          period: normalizePricePeriod(room.period || DEFAULT_PRICE_PERIOD),
          photos: Array.isArray(room.photos) ? room.photos : [],
        }))
      : [
          {
            id: 'room-001',
            type: '',
            price: '',
            period: DEFAULT_PRICE_PERIOD,
            capacity: 1,
            totalRooms: 0,
            amenities: [],
            photos: [],
          },
        ]
  );
  const [error, setError] = useState('');

  const addRoom = () => {
    const usedTypes = new Set(rooms.map((room) => room.type).filter(Boolean));
    if (usedTypes.size >= ROOM_TYPE_OPTIONS.length) {
      toast.warning('All room detail types have been used');
      return;
    }
    setRooms((prev) => [
      ...prev,
        {
          id: `room-${String(prev.length + 1).padStart(3, '0')}`,
          type: '',
          price: '',
          period: DEFAULT_PRICE_PERIOD,
          capacity: 1,
          totalRooms: 0,
          amenities: [],
          photos: [],
        },
      ]);
  };

  const updateRoom = (idx: number, updated: RoomType) => {
    setRooms((prev) => prev.map((room, index) => (index === idx ? updated : room)));
  };

  const removeRoom = (idx: number) => {
    if (rooms.length === 1) {
      toast.error('You need at least one room type');
      return;
    }
    setRooms((prev) => prev.filter((_, index) => index !== idx));
  };

  const handleNext = () => {
    const invalid = rooms.some((room) => !room.type || !room.price || room.totalRooms === 0);
    if (invalid) {
      setError('Please complete all room detail fields before continuing');
      return;
    }
    setError('');
    onUpdate(rooms);
    onNext();
  };

  const totalRooms = rooms.reduce((sum, room) => sum + (room.totalRooms || 0), 0);
  const priceRange = rooms.filter((room) => room.price).map((room) => parseInt(room.price, 10));
  const minPrice = priceRange.length ? Math.min(...priceRange) : 0;
  const maxPrice = priceRange.length ? Math.max(...priceRange) : 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <div className="gradient-hero px-6 py-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
            <BedDouble size={20} className="text-white" />
          </div>
          <div>
            <h2 className="font-display text-xl font-black text-white">Room Details &amp; Pricing</h2>
            <p className="text-white/75 text-sm">Step 4 of 5 - Define each room detail and price</p>
          </div>
        </div>
      </div>

      <div className="p-6">
        {totalRooms > 0 && (
          <div className="flex flex-wrap gap-4 p-4 bg-violet-50 border border-violet-100 rounded-xl mb-6 animate-fade-in">
            <div className="text-center">
              <div className="font-display text-xl font-black text-violet-700 tabular-nums">{totalRooms}</div>
              <div className="text-xs text-violet-600 font-semibold">Total Rooms</div>
            </div>
            <div className="w-px bg-violet-200 self-stretch" />
            <div className="text-center">
              <div className="font-display text-xl font-black text-violet-700">{rooms.length}</div>
              <div className="text-xs text-violet-600 font-semibold">Room Details</div>
            </div>
            {minPrice > 0 && (
              <>
                <div className="w-px bg-violet-200 self-stretch" />
                <div className="text-center">
                  <div className="font-display text-xl font-black text-violet-700 tabular-nums">
                    GHS {minPrice === maxPrice ? minPrice : `${minPrice}-${maxPrice}`}
                  </div>
                  <div className="text-xs text-violet-600 font-semibold">Price Range</div>
                </div>
              </>
            )}
          </div>
        )}

        <div className="space-y-4 mb-4">
          {rooms.map((room, idx) => {
            const availableRoomTypes: string[] = ROOM_TYPE_OPTIONS.filter(
              (roomType) =>
                room.type === roomType ||
                !rooms.some((otherRoom) => otherRoom.id !== room.id && otherRoom.type === roomType)
            );
            if (room.type && !availableRoomTypes.includes(room.type)) {
              availableRoomTypes.unshift(room.type);
            }

            return (
              <RoomCard
                key={room.id}
                room={room}
                idx={idx}
                availableRoomTypes={availableRoomTypes}
                onUpdate={(updated) => updateRoom(idx, updated)}
                onRemove={() => removeRoom(idx)}
              />
            );
          })}
        </div>

        {new Set(rooms.map((room) => room.type).filter(Boolean)).size < ROOM_TYPE_OPTIONS.length && (
          <button
            type="button"
            onClick={addRoom}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl border-2 border-dashed border-violet-200 text-violet-700 text-sm font-bold hover:border-violet-400 hover:bg-violet-50 transition-all duration-150 mb-4"
          >
            <Plus size={16} /> Add Another Room Detail
          </button>
        )}

        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-xl mb-4">
            <AlertCircle size={15} className="text-red-500 flex-shrink-0" />
            <p className="text-xs font-semibold text-red-600">{error}</p>
          </div>
        )}

        <div className="flex justify-between">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50 transition-all"
          >
            <ChevronLeft size={16} /> Back
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="btn-primary flex items-center gap-2 min-w-[180px] justify-center"
          >
            Review &amp; Launch <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
