import { createClient, SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

// Get Supabase config from environment variables with fallbacks
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL 
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY 
const supabaseProjectId = 'irkwyhrfdxxcxzblvgco';

// Custom storage with better error handling
const ExpoAsyncStorage = {
  getItem: async (key: string) => {
    try {
      return await AsyncStorage.getItem(key);
    } catch (error) {
      console.error('AsyncStorage getItem error:', error);
      return null;
    }
  },
  setItem: async (key: string, value: string) => {
    try {
      await AsyncStorage.setItem(key, value);
    } catch (error) {
      console.error('AsyncStorage setItem error:', error);
    }
  },
  removeItem: async (key: string) => {
    try {
      await AsyncStorage.removeItem(key);
    } catch (error) {
      console.error('AsyncStorage removeItem error:', error);
    }
  },
};

// Create Supabase client with options
const options = {
  auth: {
    storage: ExpoAsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
  global: {
    headers: {
      'x-project-id': supabaseProjectId,
    },
  },
  db: {
    schema: 'public',
  },
};

// Create and export the Supabase client
export const supabase = createClient(supabaseUrl, supabaseAnonKey, options);

// Handle app state changes to refresh session
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});

// Retry function for critical operations
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  delay = 1000
): Promise<T> {
  let lastError: Error;
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      // Don't retry if it's an auth error or validation error
      if (error instanceof Error) {
        const message = error.message.toLowerCase();
        if (message.includes('invalid login credentials') ||
            message.includes('email not confirmed') ||
            message.includes('jwt') ||
            message.includes('403') ||
            message.includes('401') ||
            message.includes('user already registered')) {
          throw error;
        }
      }
      
      console.log(`Retry attempt ${i + 1}/${maxRetries} failed:`, error);
      
      if (i < maxRetries - 1) {
        // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, i)));
      }
    }
  }
  
  throw lastError!;
}

// Helper for handling Supabase errors consistently
export const handleSupabaseError = (error: any): string => {
  if (!error) return 'An unexpected error occurred';
  
  // Handle network errors
  if (error.message?.includes('Failed to fetch') || 
      error.message?.includes('Network request failed') ||
      error.message?.includes('NetworkError')) {
    return 'Network error. Please check your internet connection.';
  }
  
  // Handle timeout errors
  if (error.message?.includes('timeout') || error.code === 'timeout') {
    return 'Request timed out. Please try again.';
  }
  
  // Handle specific Supabase error codes
  switch (error.code) {
    case 'PGRST301':
      return 'Database connection error. Please try again.';
    case '42501':
      return 'Permission denied. You don\'t have access to this resource.';
    case '42P01':
      return 'System configuration error. Please contact support.';
    case '23505':
      return 'This record already exists.';
    case '23503':
      return 'This operation violates data integrity.';
    case '22P02':
      return 'Invalid data format. Please check your input.';
  }
  
  // Handle error codes that start with specific prefixes
  if (error.code?.startsWith('22')) {
    return 'Invalid data format. Please check your input.';
  }
  if (error.code?.startsWith('23')) {
    return 'Data constraint violation. Please check your input.';
  }
  
  // Handle auth errors
  if (error.message?.includes('JWT')) {
    return 'Your session has expired. Please login again.';
  }
  if (error.message?.includes('Invalid login credentials')) {
    return 'Invalid email or password.';
  }
  if (error.message?.includes('Email not confirmed')) {
    return 'Please verify your email address.';
  }
  if (error.message?.includes('User already registered')) {
    return 'An account with this email already exists.';
  }
  if (error.message?.includes('Password should be at least 6 characters')) {
    return 'Password must be at least 6 characters.';
  }
  
  return error.message || 'An unexpected error occurred';
};

// Helper to check if error is retryable
export const isRetryableError = (error: any): boolean => {
  if (!error) return false;
  
  const nonRetryableMessages = [
    'invalid login credentials',
    'email not confirmed',
    'jwt',
    '403',
    '401',
    'user already registered',
    'password should be'
  ];
  
  if (error.message && nonRetryableMessages.some(msg => 
    error.message.toLowerCase().includes(msg))) {
    return false;
  }
  
  // Network errors are retryable
  if (error.message?.includes('Failed to fetch') || 
      error.message?.includes('Network request failed')) {
    return true;
  }
  
  // 5xx errors are retryable
  if (error.code?.startsWith('5') || error.status?.toString().startsWith('5')) {
    return true;
  }
  
  // Timeouts are retryable
  if (error.message?.includes('timeout') || error.code === 'timeout') {
    return true;
  }
  
  return false;
};