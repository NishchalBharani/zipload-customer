import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { supabase } from '../lib/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Profile } from '../types';

interface AuthStore {
  user: Profile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  sessionExpiry: Date | null;
  error: string | null;
  
  setUser: (user: Profile | null) => void;
  fetchProfile: (userId: string) => Promise<void>;
  signOut: () => Promise<void>;
  initialize: () => Promise<void>;
  clearError: () => void;
}

// Flag to prevent multiple initializations
let isInitialized = false;
let authSubscription: { unsubscribe?: () => void } | null = null;

export const useAuthStore = create<AuthStore>()(
  persist(
    (set, get) => ({
      user: null,
      isLoading: true,
      isAuthenticated: false,
      sessionExpiry: null,
      error: null,

      setUser: (user) => set({ 
        user, 
        isAuthenticated: !!user,
        error: null 
      }),

      clearError: () => set({ error: null }),

      fetchProfile: async (userId: string) => {
        try {
          const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', userId)
            .single();

          if (error) {
            console.error('fetchProfile error:', error);
            return;
          }

          if (data) {
            set({ 
              user: data, 
              isAuthenticated: true,
              error: null 
            });
          }
        } catch (e) {
          console.error('fetchProfile exception:', e);
        }
      },

      signOut: async () => {
        try {
          set({ isLoading: true });
          await supabase.auth.signOut();
          set({ 
            user: null, 
            isAuthenticated: false,
            sessionExpiry: null,
            error: null 
          });
        } catch (error) {
          console.error('signOut error:', error);
        } finally {
          set({ isLoading: false });
        }
      },

      initialize: async () => {
        // Prevent multiple initializations
        if (isInitialized) {
          set({ isLoading: false });
          return;
        }

        set({ isLoading: true, error: null });
        isInitialized = true;
        
        try {
          // Clean up existing subscription
          if (authSubscription?.unsubscribe) {
            authSubscription.unsubscribe();
            authSubscription = null;
          }

          const { data: { session }, error } = await supabase.auth.getSession();

          if (error) {
            console.error('getSession error:', error);
            set({ error: error.message, isLoading: false });
            return;
          }

          if (session?.user) {
            await get().fetchProfile(session.user.id);
            set({ 
              sessionExpiry: session.expires_at ? new Date(session.expires_at * 1000) : null,
              isLoading: false,
            });
          } else {
            set({ isLoading: false });
          }

          // Set up auth state change listener - only once
          const { data: authData } = supabase.auth.onAuthStateChange(
            async (event, session) => {
              console.log('Auth event:', event);
              
              if (event === 'SIGNED_IN' && session?.user) {
                await get().fetchProfile(session.user.id);
                set({ 
                  sessionExpiry: session.expires_at ? new Date(session.expires_at * 1000) : null,
                  error: null,
                  isLoading: false,
                });
              } else if (event === 'SIGNED_OUT') {
                set({ 
                  user: null, 
                  isAuthenticated: false,
                  sessionExpiry: null,
                  error: null,
                });
              } else if (event === 'TOKEN_REFRESHED' && session?.user) {
                set({ 
                  sessionExpiry: session.expires_at ? new Date(session.expires_at * 1000) : null,
                });
              }
            }
          );
          authSubscription = authData.subscription;

        } catch (e) {
          console.error('initialize exception:', e);
          set({ error: 'Failed to initialize app', isLoading: false });
        }
      },
    }),
    {
      name: 'auth-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ 
        user: state.user,
        sessionExpiry: state.sessionExpiry,
      }),
    }
  )
);
