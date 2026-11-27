import { onboardingRequest } from '../lib/api'
import { useAuth } from '../lib/auth-context'
import { isLocalSessionToken } from '../lib/local-session'
import { colors, radii, space } from '../lib/theme'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as ImageManipulator from 'expo-image-manipulator'
import { sampleFrame } from '../lib/liveness'
import {
  advanceMobileLiveness,
  createMobileLivenessState,
  type MobileFrame,
  type MobileLivenessState,
} from '../lib/livenessMachine'
import * as Speech from 'expo-speech'
import { Redirect } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'

export default function OnboardingScreen() {
  const { token, user, ready, refreshUser } = useAuth()
  const cameraRef = useRef<CameraView>(null)
  const cancelVerificationRef = useRef(false)
  const machineRef = useRef(createMobileLivenessState())
  const [perm, requestPerm] = useCameraPermissions()

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [serviceNumber, setServiceNumber] = useState('')
  const [phone, setPhone] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [jpegDataUrl, setJpegDataUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showCamera, setShowCamera] = useState(false)
  const [cameraKey, setCameraKey] = useState(0)
  const [cameraReady, setCameraReady] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [verificationInstruction, setVerificationInstruction] = useState('Centre your face, then start verification.')
  const [faceStatus, setFaceStatus] = useState<'none' | 'one' | 'many'>('none')
  const [steps, setSteps] = useState<{ label: string; done: boolean }[]>([])
  const lastSpokenRef = useRef('')

  function speak(text: string) {
    if (text === lastSpokenRef.current) return
    lastSpokenRef.current = text
    Speech.stop()
    Speech.speak(text, { rate: 1.05 })
  }

  function buildSteps(s: MobileLivenessState) {
    const first = s.order === 'blink-first' ? 'Blink once' : 'Turn your head'
    const second = s.order === 'blink-first' ? 'Turn your head' : 'Blink once'
    return [
      { label: 'Face centred', done: s.phase !== 'align' },
      { label: first, done: s.challengeIndex >= 1 },
      { label: second, done: s.challengeIndex >= 2 },
      { label: 'Hold still', done: s.phase === 'captured' },
    ]
  }

  useEffect(() => {
    const p = user?.profile
    if (!p) return
    const parts = String(p.name ?? '').trim().split(/\s+/).filter(Boolean)
    setFirstName(parts[0] ?? '')
    setLastName(parts.slice(1).join(' '))
    setServiceNumber(p.serviceNumber ?? '')
    setPhone(p.phone ?? '')
    if (!user.onboardingComplete) {
      setJpegDataUrl(null)
    } else if (p.pictureDataUrl?.startsWith('data:image/jpeg') || p.pictureDataUrl?.startsWith('data:image/png')) {
      setJpegDataUrl(p.pictureDataUrl)
    }
  }, [user?.id])

  useEffect(() => () => {
    cancelVerificationRef.current = true
    Speech.stop()
  }, [])

  if (!ready || !token) return null
  if (isLocalSessionToken(token)) return <Redirect href="/" />
  if (!user || user.portalId !== 'field') return <Redirect href="/login" />
  if (user.onboardingComplete && !user.passwordMustChange) return <Redirect href="/" />

  const needPassword = !user.onboardingComplete || user.passwordMustChange

  function openCamera() {
    setError(null)
    setCameraReady(false)
    // Bump the key so every open mounts a fresh native camera session.
    setCameraKey((k) => k + 1)
    setShowCamera(true)
  }

  async function startVerification() {
    setError(null)
    if (!cameraRef.current || !cameraReady || verifying) return
    setVerifying(true)
    cancelVerificationRef.current = false
    machineRef.current = createMobileLivenessState()
    setSteps(buildSteps(machineRef.current))
    lastSpokenRef.current = ''
    setVerificationInstruction('Look straight at the camera and hold still.')
    speak('Look straight at the camera and hold still.')
    try {
      while (!cancelVerificationRef.current) {
        const photo = await cameraRef.current?.takePictureAsync({
          quality: 0.3,
          skipProcessing: true,
          shutterSound: false,
        })
        if (cancelVerificationRef.current) break
        if (!photo?.uri) throw new Error('Camera did not return an image.')
        let sample
        try {
          sample = await sampleFrame(photo.uri)
        } catch {
          sample = {
            uri: photo.uri,
            faceCount: 0,
            minEyeOpen: null,
            rotationY: null,
            faceWidthFraction: null,
          }
        }
        if (cancelVerificationRef.current) break
        const frame: MobileFrame = { ...sample, t: Date.now() }
        setFaceStatus(frame.faceCount === 1 ? 'one' : frame.faceCount > 1 ? 'many' : 'none')
        const transition = advanceMobileLiveness(machineRef.current, frame)
        machineRef.current = transition.state
        setSteps(buildSteps(transition.state))
        const message = transition.resetMessage ?? transition.instruction
        setVerificationInstruction(message)
        speak(message)
        if (!transition.captureNow) continue

        const manip = await ImageManipulator.manipulateAsync(photo.uri, [], {
          compress: 0.85,
          format: ImageManipulator.SaveFormat.JPEG,
          base64: true,
        })
        if (!manip.base64) throw new Error('Could not encode photo.')
        if (cancelVerificationRef.current) break
        speak('Identity verified.')
        setJpegDataUrl(`data:image/jpeg;base64,${manip.base64}`)
        setShowCamera(false)
        break
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Photo capture failed.')
      // A failed takePictureAsync leaves the native session unusable; close the
      // view so "Start verification" retries against a freshly mounted camera.
      setShowCamera(false)
    } finally {
      setVerifying(false)
    }
  }

  async function onSave() {
    setError(null)
    if (!user) {
      setError('User information is unavailable.')
      return
    }
    if (!firstName.trim() || !lastName.trim() || !serviceNumber.trim() || !phone.trim()) {
      setError('First name, last name, service number, and phone are required.')
      return
    }
    const picOk =
      jpegDataUrl &&
      (jpegDataUrl.startsWith('data:image/jpeg') || jpegDataUrl.startsWith('data:image/png'))
    if (!picOk) {
      setError(
        !user.onboardingComplete
          ? 'A live photo captured in this session is required to complete onboarding.'
          : 'Add a profile photo.',
      )
      return
    }
    if (!user.onboardingComplete && !jpegDataUrl.startsWith('data:image/jpeg')) {
      setError('A live JPEG photo captured in this session is required to complete onboarding.')
      return
    }
    if (needPassword) {
      if (newPassword.length < 8) {
        setError('New password must be at least 8 characters.')
        return
      }
      if (newPassword !== confirmPassword) {
        setError('Passwords do not match.')
        return
      }
    }

    const authToken = token
    if (!authToken) return

    setBusy(true)
    try {
      await onboardingRequest(authToken, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        fullName: `${firstName.trim()} ${lastName.trim()}`.trim(),
        serviceNumber: serviceNumber.trim(),
        phone: phone.trim(),
        pictureDataUrl: jpegDataUrl as string,
        livenessVerified: true,
        livenessCheckedAt: new Date().toISOString(),
        ...(needPassword ? { newPassword, confirmPassword } : {}),
      })
      await refreshUser()
    } catch (e) {
      const msg = e && typeof e === 'object' && 'message' in e ? String((e as Error).message) : 'Save failed.'
      setError(msg)
    } finally {
      setBusy(false)
    }
  }

  if (!perm?.granted) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text style={styles.title}>Camera access</Text>
          <Text style={styles.body}>We need the camera once for your verification photo (JPEG).</Text>
          {perm && !perm.canAskAgain ? (
            <>
              <Text style={styles.err}>
                Android has blocked the camera for this app, so the prompt will not appear. Turn it on in
                Settings, then come back.
              </Text>
              <Pressable onPress={() => void Linking.openSettings()} style={styles.btn}>
                <Text style={styles.btnText}>Open app settings</Text>
              </Pressable>
            </>
          ) : (
            <Pressable onPress={() => requestPerm()} style={styles.btn}>
              <Text style={styles.btnText}>Allow camera</Text>
            </Pressable>
          )}
        </View>
      </SafeAreaView>
    )
  }

  if (showCamera) {
    return (
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <CameraView
          key={cameraKey}
          ref={cameraRef}
          style={{ flex: 1 }}
          facing="front"
          animateShutter={false}
          onCameraReady={() => setCameraReady(true)}
          onMountError={(e) => {
            setError(e.message ? `Camera failed to start: ${e.message}` : 'Camera failed to start.')
            setShowCamera(false)
          }}
        />
        <View style={styles.camHint}>
          {verifying ? (
            <View
              style={[
                styles.faceChip,
                faceStatus === 'one' ? styles.faceChipOk : styles.faceChipBad,
              ]}
            >
              <Text style={styles.faceChipText}>
                {faceStatus === 'one' ? 'Face detected' : faceStatus === 'many' ? 'Multiple faces' : 'No face'}
              </Text>
            </View>
          ) : null}
          {verifying && steps.length ? (
            <View style={styles.stepsRow}>
              {steps.map((s) => (
                <View key={s.label} style={[styles.stepChip, s.done && styles.stepChipDone]}>
                  <Text style={[styles.stepChipText, s.done && styles.stepChipTextDone]}>
                    {s.done ? '✓ ' : ''}
                    {s.label}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          <Text style={styles.camHintText}>
            {verificationInstruction}
          </Text>
          {error ? <Text style={styles.camErr}>{error}</Text> : null}
        </View>
        <SafeAreaView style={styles.camBar}>
          <Pressable
            onPress={() => {
              cancelVerificationRef.current = true
              Speech.stop()
              setVerifying(false)
              setShowCamera(false)
            }}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>Cancel</Text>
          </Pressable>
          <Pressable
            onPress={startVerification}
            style={[styles.btn, (verifying || !cameraReady) && { opacity: 0.7 }]}
            disabled={verifying || !cameraReady}
          >
            {verifying || !cameraReady ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>Start verification</Text>
            )}
          </Pressable>
        </SafeAreaView>
      </View>
    )
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.kicker}>One-time setup</Text>
        <Text style={styles.title}>Officer profile</Text>
        <Text style={styles.body}>Details must match your service records. Photo is stored as JPEG.</Text>

        <View style={styles.card}>
          <Text style={styles.label}>First name</Text>
          <TextInput value={firstName} onChangeText={setFirstName} style={styles.input} autoCapitalize="words" />

          <Text style={[styles.label, { marginTop: space.md }]}>Last name</Text>
          <TextInput value={lastName} onChangeText={setLastName} style={styles.input} autoCapitalize="words" />

          <Text style={[styles.label, { marginTop: space.md }]}>Service number</Text>
          <TextInput value={serviceNumber} onChangeText={setServiceNumber} style={styles.input} />

          <Text style={[styles.label, { marginTop: space.md }]}>Phone</Text>
          <TextInput
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            style={styles.input}
          />

          {needPassword ? (
            <>
              <Text style={[styles.label, { marginTop: space.md }]}>New password</Text>
              <TextInput
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
                style={styles.input}
              />
              <Text style={[styles.label, { marginTop: space.md }]}>Confirm password</Text>
              <TextInput
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                style={styles.input}
              />
            </>
          ) : null}

          <Text style={[styles.label, { marginTop: space.md }]}>Verification photo</Text>
          <Pressable onPress={openCamera} style={styles.photoBtn}>
            <Text style={styles.photoBtnText}>{jpegDataUrl ? 'Retake photo (JPEG)' : 'Take photo (JPEG)'}</Text>
          </Pressable>

          {error ? <Text style={styles.err}>{error}</Text> : null}

          <Pressable onPress={onSave} disabled={busy} style={[styles.btn, busy && { opacity: 0.75 }]}>
            {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Save and continue</Text>}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: space.lg, paddingBottom: space.xl },
  center: { flex: 1, justifyContent: 'center', padding: space.lg },
  kicker: { fontSize: 13, color: colors.muted, marginBottom: space.xs, fontWeight: '600' },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  body: { fontSize: 15, color: colors.muted, marginTop: space.sm, marginBottom: space.lg, lineHeight: 22 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: space.xs },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 16,
    color: colors.text,
    backgroundColor: '#fafbfc',
  },
  photoBtn: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.sm,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: colors.primaryMuted,
  },
  photoBtnText: { color: colors.primary, fontWeight: '600', fontSize: 15 },
  err: { color: colors.danger, marginTop: space.md, fontSize: 14 },
  btn: {
    marginTop: space.lg,
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  camBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    backgroundColor: '#111',
  },
  secondary: { padding: space.sm },
  secondaryText: { color: '#ccc', fontSize: 16 },
  camHint: {
    position: 'absolute',
    bottom: 110,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  camHintText: { color: '#fff', fontSize: 17, textAlign: 'center', fontWeight: '700', marginTop: space.sm },
  camErr: { color: '#ff9b9b', fontSize: 14, textAlign: 'center', marginTop: space.sm },
  faceChip: {
    paddingHorizontal: space.md,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: space.sm,
  },
  faceChipOk: { backgroundColor: 'rgba(22,163,74,0.85)' },
  faceChipBad: { backgroundColor: 'rgba(220,38,38,0.85)' },
  faceChipText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  stepsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  stepChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  stepChipDone: { backgroundColor: 'rgba(22,163,74,0.85)' },
  stepChipText: { color: '#ddd', fontSize: 12, fontWeight: '600' },
  stepChipTextDone: { color: '#fff' },
})
