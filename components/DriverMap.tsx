import { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Dimensions } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE, Region } from 'react-native-maps';
import { supabase } from '../lib/supabase';
import { Colors, FontFamily, FontSize, Spacing, Radius, VehicleConfig } from '../constants/theme';

const { width } = Dimensions.get('window');
const MAP_HEIGHT = 280;

interface DriverMapProps {
  pickupAddress: string;
  dropAddress: string;
  pickupCoords?: { latitude: number; longitude: number };
  dropCoords?: { latitude: number; longitude: number };
  driverId?: string | null;
  vehicleType?: string;
  isActive?: boolean;
}

interface DriverLocation {
  latitude: number;
  longitude: number;
  heading?: number;
}

const VEHICLE_EMOJI: Record<string, string> = {
  bike: '🏍️',
  three_wheeler: '🛺',
  truck: '🚛',
};

const DEFAULT_REGION = {
  latitude: 28.6139,
  longitude: 77.2090,
  latitudeDelta: 0.05,
  longitudeDelta: 0.05,
};

export default function DriverMap({
  pickupAddress,
  dropAddress,
  driverId,
  vehicleType = 'bike',
  isActive = true,
}: DriverMapProps) {
  const [driverLocation, setDriverLocation] = useState<DriverLocation | null>(null);
  const [loading, setLoading] = useState(true);
  const [region, setRegion] = useState<Region>(DEFAULT_REGION);
  const mapRef = useRef<MapView>(null);

  useEffect(() => {
    if (!driverId || !isActive) {
      setLoading(false);
      return;
    }

    const fetchInitialLocation = async () => {
      const { data } = await supabase
        .from('driver_locations')
        .select('*')
        .eq('driver_id', driverId)
        .single();

      if (data && 'location' in data && data.location) {
        const coords = parsePoint(data.location as string);
        if (coords) {
          setDriverLocation(coords);
          centerOnLocation(coords);
        }
      }
      setLoading(false);
    };

    fetchInitialLocation();

    const channel = supabase
      .channel(`driver-location-${driverId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'driver_locations',
          filter: `driver_id=eq.${driverId}`,
        },
        (payload) => {
          const newData = payload.new as { location?: string } | null;
          if (newData?.location) {
            const coords = parsePoint(newData.location);
            if (coords) {
              setDriverLocation(coords);
              if (mapRef.current) {
                mapRef.current.animateToRegion({
                  ...coords,
                  latitudeDelta: 0.02,
                  longitudeDelta: 0.02,
                }, 500);
              }
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.channel(`driver-location-${driverId}`).unsubscribe();
    };
  }, [driverId, isActive]);

  const parsePoint = (point: string): { latitude: number; longitude: number } | null => {
    try {
      const match = point.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
      if (match) {
        return {
          longitude: parseFloat(match[1]),
          latitude: parseFloat(match[2]),
        };
      }
      return null;
    } catch {
      return null;
    }
  };

  const centerOnLocation = (coords: { latitude: number; longitude: number }) => {
    if (mapRef.current) {
      mapRef.current.animateToRegion({
        ...coords,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      }, 500);
    } else {
      setRegion({
        ...coords,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      });
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.mapWrapper}>
        <MapView
          ref={mapRef}
          style={styles.map}
          provider={PROVIDER_GOOGLE}
          initialRegion={region}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          showsScale={false}
          loadingEnabled={true}
          loadingIndicatorColor={Colors.primary}
        >
          <Marker
            coordinate={{
              latitude: region.latitude,
              longitude: region.longitude,
            }}
            title="Pickup"
            description={pickupAddress}
            anchor={{ x: 0.5, y: 1 }}
            tracksViewChanges={false}
          >
            <View style={styles.pickupMarker}>
              <View style={styles.pickupDot} />
              <View style={styles.pickupPin} />
            </View>
          </Marker>

          <Marker
            coordinate={{
              latitude: region.latitude + 0.03,
              longitude: region.longitude + 0.02,
            }}
            title="Drop"
            description={dropAddress}
            anchor={{ x: 0.5, y: 1 }}
            tracksViewChanges={false}
          >
            <View style={styles.dropMarker}>
              <View style={styles.dropDot} />
              <View style={styles.dropPin} />
            </View>
          </Marker>

          {driverLocation && (
            <Marker
              coordinate={driverLocation}
              title="Driver"
              description={`${VEHICLE_EMOJI[vehicleType] || '🏍️'} Your driver is on the way`}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={true}
              rotation={driverLocation.heading || 0}
            >
              <View style={styles.driverMarker}>
                <Text style={styles.driverEmoji}>
                  {VEHICLE_EMOJI[vehicleType] || '🏍️'}
                </Text>
              </View>
            </Marker>
          )}

          {driverLocation && (
            <Polyline
              coordinates={[
                {
                  latitude: region.latitude,
                  longitude: region.longitude,
                },
                driverLocation,
                {
                  latitude: region.latitude + 0.03,
                  longitude: region.longitude + 0.02,
                },
              ]}
              strokeColor={Colors.primary}
              strokeWidth={3}
              lineDashPattern={[10, 5]}
              lineCap="round"
              lineJoin="round"
            />
          )}
        </MapView>

        {loading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator color={Colors.primary} size="large" />
            <Text style={styles.loadingText}>Loading map...</Text>
          </View>
        )}

        {!loading && !driverLocation && isActive && (
          <View style={styles.noLocationOverlay}>
            <Text style={styles.noLocationEmoji}>📍</Text>
            <Text style={styles.noLocationText}>Waiting for driver location...</Text>
          </View>
        )}
      </View>

      {driverLocation && isActive && (
        <View style={styles.driverInfo}>
          <View style={styles.driverInfoLeft}>
            <Text style={styles.driverEmojiLarge}>
              {VEHICLE_EMOJI[vehicleType] || '🏍️'}
            </Text>
            <View style={styles.driverInfoText}>
              <Text style={styles.driverInfoLabel}>Driver is on the way</Text>
              <Text style={styles.driverInfoSub}>Live tracking enabled</Text>
            </View>
          </View>
          <View style={styles.liveIndicator}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.lg,
  },
  mapWrapper: {
    height: MAP_HEIGHT,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    backgroundColor: Colors.bgSurface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  map: {
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.bgSurface + 'EE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
  },
  noLocationOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.bgSurface + 'EE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  noLocationEmoji: {
    fontSize: 40,
    marginBottom: Spacing.sm,
  },
  noLocationText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
  },

  pickupMarker: {
    alignItems: 'center',
  },
  pickupDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.primary,
    borderWidth: 3,
    borderColor: Colors.white,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  pickupPin: {
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: Colors.primary,
    marginTop: -2,
  },

  dropMarker: {
    alignItems: 'center',
  },
  dropDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.accent,
    borderWidth: 3,
    borderColor: Colors.white,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  dropPin: {
    width: 0,
    height: 0,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: Colors.accent,
    marginTop: -2,
  },

  driverMarker: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: Colors.white,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 8,
  },
  driverEmoji: {
    fontSize: 24,
  },

  driverInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radius.lg,
    padding: Spacing.base,
    marginTop: -Spacing.sm,
    marginHorizontal: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  driverInfoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  driverEmojiLarge: {
    fontSize: 32,
  },
  driverInfoText: {},
  driverInfoLabel: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.sm,
    color: Colors.textPrimary,
  },
  driverInfoSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.primary + '20',
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  liveText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
    letterSpacing: 1,
  },
});
