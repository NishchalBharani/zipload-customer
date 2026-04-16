// Add missing enum types that match your schema
// export type UserRole = 'customer' | 'driver' | 'admin';

// Use const assertions for better type safety
export const VEHICLE_TYPES = {
  BIKE: 'bike',
  THREE_WHEELER: 'three_wheeler',
  TRUCK: 'truck',
} as const;

export type VehicleType = typeof VEHICLE_TYPES[keyof typeof VEHICLE_TYPES];

export const ORDER_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'accepted',
  PICKUP: 'pickup',
  IN_TRANSIT: 'in_transit',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
} as const;

export type OrderStatus = typeof ORDER_STATUS[keyof typeof ORDER_STATUS];

export const PAYMENT_METHODS = {
  COD: 'cod',
  UPI: 'upi',
  CARD: 'card',
  WALLET: 'wallet',
} as const;

export type PaymentMethod = typeof PAYMENT_METHODS[keyof typeof PAYMENT_METHODS];

export const PAYMENT_STATUS = {
  PENDING: 'pending',
  PAID: 'paid',
  FAILED: 'failed',
  REFUNDED: 'refunded',
} as const;

export type PaymentStatus = typeof PAYMENT_STATUS[keyof typeof PAYMENT_STATUS];

export const USER_ROLES = {
  CUSTOMER: 'customer',
  DRIVER: 'driver',
  ADMIN: 'admin',
} as const;

export type UserRole = typeof USER_ROLES[keyof typeof USER_ROLES];

// Location type without toGeoJSON for now (we'll add it as a method)
export interface LocationPoint {
  latitude: number;
  longitude: number;
  address: string;
  name?: string;
  // Optional method - we'll implement this when needed
  toGeoJSON?(): { type: 'Point'; coordinates: [number, number] };
}

// Helper function to convert LocationPoint to GeoJSON
export const locationToGeoJSON = (location: LocationPoint): { type: 'Point'; coordinates: [number, number] } => {
  return {
    type: 'Point',
    coordinates: [location.longitude, location.latitude], // GeoJSON uses [lng, lat]
  };
};

export interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  avatar_url: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface VehiclePricing {
  id: string;
  vehicle: VehicleType;
  display_name: string;
  icon_name: string;
  base_fare: number;
  per_km_rate: number;
  per_kg_rate: number;
  min_fare: number;
  max_weight_kg: number;
  is_active: boolean;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  driver_id: string | null;
  vehicle_type: VehicleType;

  pickup_address: string;
  pickup_location: any; // Using any for now - will be PostGIS point
  pickup_contact_name: string | null;
  pickup_contact_phone: string | null;

  drop_address: string;
  drop_location: any; // Using any for now - will be PostGIS point
  drop_contact_name: string | null;
  drop_contact_phone: string | null;

  package_description: string | null;
  weight_kg: number;
  distance_km: number | null;

  base_fare: number;
  distance_fare: number;
  weight_fare: number;
  surge_multiplier: number;
  total_fare: number;

  payment_method: PaymentMethod;
  payment_status: PaymentStatus;

  status: OrderStatus;
  scheduled_at: string | null;
  accepted_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;

  customer_note: string | null;
  proof_of_delivery: string | null;

  promo_code: string | null;
  discount_amount: number;

  created_at: string;
  updated_at: string;
}

export interface FareEstimate {
  vehicle: VehicleType;
  display_name: string;
  base_fare: number;
  distance_fare: number;
  weight_fare: number;
  surge_multiplier: number;
  total_fare: number;
  eta_minutes: number;
}

export interface DriverProfile {
  id: string;
  vehicle_type: VehicleType;
  vehicle_number: string;
  vehicle_model: string | null;
  license_number: string;
  is_approved: boolean;
  is_online: boolean;
  is_available: boolean;
  total_earnings: number;
  total_deliveries: number;
  avg_rating: number;
  current_location: any | null;
  created_at: string;
  updated_at: string;
}

export interface DriverEarning {
  id: string;
  driver_id: string;
  order_id: string | null;
  amount: number;
  type: 'delivery' | 'bonus' | 'deduction';
  note: string | null;
  created_at: string;
}

export interface OrderAssignment {
  id: string;
  order_id: string;
  driver_id: string;
  assigned_at: string;
  accepted_at: string | null;
  rejected_at: string | null;
  expires_at: string;
}

export interface Rating {
  id: string;
  order_id: string;
  customer_id: string;
  driver_id: string | null;
  rating: number;
  review: string | null;
  tags: string[] | null;
  created_at: string;
}

export interface PromoCode {
  id: string;
  code: string;
  description: string | null;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_order_value: number;
  max_discount: number | null;
  max_uses: number | null;
  uses_count: number;
  valid_from: string;
  valid_until: string | null;
  is_active: boolean;
  created_at: string;
}

export interface SavedAddress {
  id: string;
  user_id: string;
  label: string;
  address_text: string;
  location: any | null;
  created_at: string;
}

export type NotificationType = 'order_update' | 'promo' | 'system';

export interface AppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: NotificationType;
  data: Record<string, unknown> | null;
  is_read: boolean;
  created_at: string;
}

// Database response types
export interface DatabaseResponse<T> {
  data: T | null;
  error: Error | null;
  status: number;
  statusText: string;
}