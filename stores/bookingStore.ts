import { create } from 'zustand';
import { VehicleType, LocationPoint } from '../types';

interface BookingContact {
  name: string;
  phone: string;
}

interface BookingStore {
  pickup: LocationPoint | null;
  drop: LocationPoint | null;
  pickupContact: BookingContact | null;
  dropContact: BookingContact | null;
  selectedVehicle: VehicleType | null;
  weight_kg: number;
  package_description: string;
  customerNote: string;
  promoCode: string;
  paymentMethod: 'cod' | 'upi';

  setPickup: (location: LocationPoint) => void;
  setDrop: (location: LocationPoint) => void;
  setPickupContact: (contact: BookingContact) => void;
  setDropContact: (contact: BookingContact) => void;
  setSelectedVehicle: (vehicle: VehicleType) => void;
  setWeight: (weight: number) => void;
  setPackageDescription: (desc: string) => void;
  setCustomerNote: (note: string) => void;
  setPromoCode: (code: string) => void;
  setPaymentMethod: (method: 'cod' | 'upi') => void;
  reset: () => void;
}

export const useBookingStore = create<BookingStore>((set) => ({
  pickup: null,
  drop: null,
  pickupContact: null,
  dropContact: null,
  selectedVehicle: null,
  weight_kg: 1,
  package_description: '',
  customerNote: '',
  promoCode: '',
  paymentMethod: 'cod',

  setPickup: (pickup) => set({ pickup }),
  setDrop: (drop) => set({ drop }),
  setPickupContact: (pickupContact) => set({ pickupContact }),
  setDropContact: (dropContact) => set({ dropContact }),
  setSelectedVehicle: (selectedVehicle) => set({ selectedVehicle }),
  setWeight: (weight_kg) => set({ weight_kg }),
  setPackageDescription: (package_description) => set({ package_description }),
  setCustomerNote: (customerNote) => set({ customerNote }),
  setPromoCode: (promoCode) => set({ promoCode }),
  setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
  reset: () => set({
    pickup: null,
    drop: null,
    pickupContact: null,
    dropContact: null,
    selectedVehicle: null,
    weight_kg: 1,
    package_description: '',
    customerNote: '',
    promoCode: '',
    paymentMethod: 'cod',
  }),
}));