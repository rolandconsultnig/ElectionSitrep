import { ErrorBoundary } from '../components/ErrorBoundary'
import { CallOverlay } from '../components/tactical/CallOverlay'
import { ApiBaseGate } from '../lib/api-base-gate'
import { AuthProvider, useAuth } from '../lib/auth-context'
import { SocketProvider, useSocket } from '../lib/socket-context'
import { colors, tactical } from '../lib/theme'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import * as Updates from 'expo-updates'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

SplashScreen.preventAutoHideAsync()

const queryClient = new QueryClient()

function useOtaUpdates() {
  const [status, setStatus] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    async function check() {
      try {
        const update = await Updates.checkForUpdateAsync()
        if (cancelled) return
        if (update.isAvailable) {
          setStatus('downloading')
          await Updates.fetchUpdateAsync()
          // Never force-reload mid-session: a hard reloadAsync() here restarts
          // the app out from under the officer (losing form state) and, when a
          // staged update fails to apply, loops launch → check → reload every
          // few seconds. The downloaded update applies on the next cold start.
          if (cancelled) return
          setStatus('ready')
          setTimeout(() => {
            if (!cancelled) setStatus(null)
          }, 8000)
        }
      } catch {
        // OTA check failed (offline, server down, no update) — silently continue
      }
    }
    void check()
    return () => { cancelled = true }
  }, [])
  return status
}

function NavStack() {
  const { ready, token, user } = useAuth()
  const otaStatus = useOtaUpdates()
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {})
  }, [ready])
  // Failsafe: never leave the splash up if startup stalls (offline, hung fetch,
  // module issue). After 8s the app must be usable regardless.
  useEffect(() => {
    const t = setTimeout(() => SplashScreen.hideAsync().catch(() => {}), 8000)
    return () => clearTimeout(t)
  }, [])

  return (
    <SocketProvider token={token} userId={user?.id ?? null} username={user?.username ?? null}>
      <StatusBar style="dark" />
      <View style={styles.shell}>
        <GeofenceBanner />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.text,
            headerShadowVisible: false,
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
        <Stack.Screen name="index" options={{ headerShown: false, contentStyle: { backgroundColor: tactical.bg } }} />
        <Stack.Screen
          name="login"
          options={{ headerShown: false, title: 'Sign in', contentStyle: { backgroundColor: tactical.bg } }}
        />
        <Stack.Screen name="onboarding" options={{ headerShown: false, title: 'Profile' }} />
        <Stack.Screen name="network-settings" options={{ title: 'Network settings', headerShown: true }} />
        <Stack.Screen name="messages" options={{ title: 'Messages from Command', headerShown: true }} />
        <Stack.Screen name="tally/[slug]" options={{ title: 'PU tally', headerShown: true }} />
        <Stack.Screen name="safety" options={{ title: 'Safety · SOS & check-in', headerShown: true }} />
        <Stack.Screen name="sitrep" options={{ title: 'Submit SitRep', headerShown: true }} />
        <Stack.Screen name="incident" options={{ title: 'Report incident', headerShown: true }} />
        <Stack.Screen name="violence" options={{ title: 'Violence & disturbance', headerShown: true }} />
        <Stack.Screen name="timeline" options={{ title: 'Operational timeline', headerShown: true }} />
        <Stack.Screen name="ec8a" options={{ title: 'EC8A evidence & tally', headerShown: true }} />
        <Stack.Screen name="materials" options={{ title: 'Sensitive materials log', headerShown: true }} />
        <Stack.Screen name="shifts" options={{ title: 'Relief & shift handover', headerShown: true }} />
        <Stack.Screen name="logistics" options={{ title: 'Logistics requests', headerShown: true }} />
        <Stack.Screen name="turnout" options={{ title: 'Voter turnout', headerShown: true }} />
        <Stack.Screen name="reference" options={{ title: 'Parties & candidates', headerShown: true }} />
        <Stack.Screen name="history" options={{ title: 'Submission history', headerShown: true }} />
        </Stack>
      </View>
      {!ready && (
        <View
          style={[StyleSheet.absoluteFillObject, { justifyContent: 'center', alignItems: 'center', backgroundColor: tactical.bg }]}
        >
          <ActivityIndicator size="large" color={tactical.cyan} />
        </View>
      )}
      {otaStatus ? (
        <View style={styles.otaBanner}>
          <ActivityIndicator size="small" color={tactical.cyan} />
          <Text style={styles.otaText}>
            {otaStatus === 'downloading' ? 'Downloading update…' : 'Update ready — applies on next restart'}
          </Text>
        </View>
      ) : null}
      <CallOverlay />
    </SocketProvider>
  )
}

function GeofenceBanner() {
  const { geofence } = useSocket()
  const insets = useSafeAreaInsets()
  const [compact, setCompact] = useState(false)
  const breachKey = geofence?.breached ? `${geofence.puName}:${Math.round(geofence.distanceM ?? 0)}` : ''
  // Re-expand whenever the breach changes (new PU or materially new distance).
  useEffect(() => { setCompact(false) }, [breachKey])
  if (!geofence?.breached) return null
  const dist = geofence.distanceM != null ? ` (${Math.round(geofence.distanceM)}m away)` : ''
  if (compact) {
    return (
      <Pressable
        onPress={() => setCompact(false)}
        style={[styles.geofenceCompact, { marginTop: insets.top + 6 }]}
        accessibilityRole="button"
        accessibilityLabel="Out of post alert — expand"
      >
        <Text style={styles.geofenceCompactText} numberOfLines={1}>
          OUT OF POST{geofence.distanceM != null ? ` · ${Math.round(geofence.distanceM)}m` : ''} · tap to expand
        </Text>
      </Pressable>
    )
  }
  return (
    <Pressable
      onPress={() => setCompact(true)}
      style={[styles.geofenceBanner, { marginTop: insets.top + 8 }]}
      accessibilityRole="button"
      accessibilityLabel="Out of post alert — tap to compact"
    >
      <Text style={styles.geofenceTitle}>OUT OF POST</Text>
      <Text style={styles.geofenceText}>
        You have left {geofence.puName}{dist}. Return to your assigned polling unit.
      </Text>
      <Text style={styles.geofenceHint}>Tap to compact this alert</Text>
    </Pressable>
  )
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ApiBaseGate>
          <AuthProvider>
            <NavStack />
          </AuthProvider>
        </ApiBaseGate>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: tactical.bg },
  otaBanner: {
    position: 'absolute',
    top: 50,
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(10,20,36,0.96)',
    borderWidth: 1,
    borderColor: tactical.borderStrong,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  otaText: { fontSize: 13, fontWeight: '600', color: tactical.cyan, letterSpacing: 0.3 },
  geofenceBanner: {
    marginTop: 8,
    marginHorizontal: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(120,16,16,0.97)',
    borderWidth: 1,
    borderColor: '#ff5c5c',
  },
  geofenceTitle: { fontSize: 12, fontWeight: '800', color: '#ffd7d7', letterSpacing: 1.6 },
  geofenceText: { fontSize: 13, fontWeight: '600', color: '#ffecec', marginTop: 3 },
  geofenceHint: { fontSize: 10, fontWeight: '600', color: '#ffb4b4', marginTop: 4, letterSpacing: 0.4 },
  geofenceCompact: {
    marginTop: 6,
    marginHorizontal: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(120,16,16,0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255,92,92,0.7)',
  },
  geofenceCompactText: { fontSize: 10, fontWeight: '800', color: '#ffd7d7', letterSpacing: 1.2 },
})
