import { Navigate, Route, Routes } from 'react-router-dom'
import { PortalGate } from './components/PortalGate'
import { useAuth } from './contexts/AuthContext'
import { postLoginPath } from './lib/navigation'
import { LandingPage } from './pages/LandingPage'
import { DirectoryPage } from './pages/DirectoryPage'
import { DownloadsPage } from './pages/DownloadsPage'
import { LoginPage } from './pages/LoginPage'
import { OnboardingPage } from './pages/OnboardingPage'
import { ProfilePage } from './pages/ProfilePage'
import { FieldSafetyPage } from './pages/portal/FieldSafetyPage'
import { IncidentCommandPage } from './pages/portal/IncidentCommandPage'
import {
  AdminAudit,
  AdminCandidates,
  AdminDashboard,
  AdminElections,
  AdminGeography,
  AdminOperationsMap,
  AdminParties,
  AdminRoles,
  AdminSettings,
  AdminUsers,
} from './pages/portal/AdminPortalPages'
import { AdminDirectoryPage } from './pages/portal/AdminDirectoryPage'
import {
  FieldDashboard,
  FieldHistory,
  FieldIncidents,
  FieldReference,
  FieldSitRep,
  FieldTurnout,
  FieldViolence,
  FieldVoting,
} from './pages/portal/FieldPortalPages'
import {
  MgmtDashboard,
  MgmtIncidents,
  MgmtMap,
  MgmtOrders,
  MgmtResults,
  MgmtSitRepFeed,
  MgmtTurnout,
  MgmtUnits,
} from './pages/portal/ManagementPortalPages'
import { FieldCommunications } from './pages/portal/FieldCommunications'
import { ManagementCommunications } from './pages/portal/ManagementCommunications'
import {
  IGPBriefing,
  IGPHotspots,
  IGPOverview,
  IGPResults,
  IGPSecurity,
  IGPSitReps,
  IGPTimeline,
} from './pages/portal/IGPPortalPages'
import { AdminCredentialBatches } from './pages/portal/AdminCredentialBatches'
import { SituationRoomDashboard } from './pages/portal/SituationRoomDashboard'
import { SituationRoomLive } from './pages/portal/SituationRoomLive'
import { SvgMonitorDashboard } from './pages/portal/SvgMonitorDashboard'
import {
  FieldTimelinePage,
  FieldEc8aPage,
  FieldMaterialsPage,
  FieldShiftsPage,
  FieldLogisticsPage,
} from './pages/portal/FieldOperationsPages'
import {
  ManagementTimelinePage,
  ManagementEc8aMirrorPage,
  ManagementMaterialsChainPage,
  ManagementRosterPage,
  ManagementLogisticsBoardPage,
  ManagementQrfBoardPage,
} from './pages/portal/ManagementOperationsPages'
import {
  PartyAttributionPage,
  StakeholderRegistryPage,
  ScenarioPlanningPage,
  TribunalEvidencePage,
} from './pages/portal/IntelligencePortalPages'
import { PredictiveAnalyticsPage } from './pages/portal/PredictiveAnalyticsPages'
import {
  InterAgencyTaskforcePage,
  CommandDirectivesPage,
  GeofencedQrfPage,
  SituationRoomSyncPage,
} from './pages/portal/CoordinationPortalPages'
import {
  OfflineSyncManagerPage,
  DeviceTelemetryPage,
  SmsGatewayParserPage,
  CryptographicAuditLedgerPage,
} from './pages/portal/TechnologyPortalPages'

function OnboardingGate() {
  const { user, bootstrapping } = useAuth()
  if (bootstrapping) {
    return (
      <div className="flex min-h-full items-center justify-center bg-[color:var(--sr-app-bg)] p-8 text-sm text-[var(--portal-muted)]">
        Restoring session…
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  if (user.onboardingComplete) return <Navigate to={postLoginPath(user)} replace />
  return <OnboardingPage />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/directory" element={<DirectoryPage />} />
      <Route path="/directory/:officeId" element={<DirectoryPage />} />
      <Route path="/downloads" element={<DownloadsPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/onboarding" element={<OnboardingGate />} />
      <Route path="/situation-room" element={<SituationRoomDashboard />} />
      <Route path="/situation-room-3" element={<SituationRoomLive />} />
      <Route path="/svg-monitor" element={<SvgMonitorDashboard />} />

      <Route path="/admin" element={<PortalGate portalId="admin" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<AdminDashboard />} />
        <Route path="elections" element={<AdminElections />} />
        <Route path="parties" element={<AdminParties />} />
        <Route path="candidates" element={<AdminCandidates />} />
        <Route path="geography" element={<AdminGeography />} />
        <Route path="directory" element={<AdminDirectoryPage />} />
        <Route path="operations-map" element={<AdminOperationsMap />} />
        <Route path="incident-command" element={<IncidentCommandPage />} />
        <Route path="users" element={<AdminUsers />} />
        <Route path="roles" element={<AdminRoles />} />
        <Route path="offline-sync" element={<OfflineSyncManagerPage />} />
        <Route path="device-telemetry" element={<DeviceTelemetryPage />} />
        <Route path="sms-gateway" element={<SmsGatewayParserPage />} />
        <Route path="crypto-ledger" element={<CryptographicAuditLedgerPage />} />
        <Route path="audit" element={<AdminAudit />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="credential-batches" element={<AdminCredentialBatches />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route path="/field" element={<PortalGate portalId="field" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<FieldDashboard />} />
        <Route path="timeline" element={<FieldTimelinePage />} />
        <Route path="ec8a" element={<FieldEc8aPage />} />
        <Route path="materials" element={<FieldMaterialsPage />} />
        <Route path="shifts" element={<FieldShiftsPage />} />
        <Route path="logistics" element={<FieldLogisticsPage />} />
        <Route path="sitrep" element={<FieldSitRep />} />
        <Route path="voting" element={<FieldVoting />} />
        <Route path="turnout" element={<FieldTurnout />} />
        <Route path="incidents" element={<FieldIncidents />} />
        <Route path="violence" element={<FieldViolence />} />
        <Route path="safety" element={<FieldSafetyPage />} />
        <Route path="reference" element={<FieldReference />} />
        <Route path="history" element={<FieldHistory />} />
        <Route path="communications" element={<FieldCommunications />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route path="/management" element={<PortalGate portalId="management" />}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<MgmtDashboard />} />
        <Route path="timeline" element={<ManagementTimelinePage />} />
        <Route path="ec8a-mirror" element={<ManagementEc8aMirrorPage />} />
        <Route path="materials-chain" element={<ManagementMaterialsChainPage />} />
        <Route path="roster" element={<ManagementRosterPage />} />
        <Route path="logistics-board" element={<ManagementLogisticsBoardPage />} />
        <Route path="qrf-board" element={<ManagementQrfBoardPage />} />
        <Route path="party-attribution" element={<PartyAttributionPage />} />
        <Route path="stakeholders" element={<StakeholderRegistryPage />} />
        <Route path="scenarios" element={<ScenarioPlanningPage />} />
        <Route path="tribunal-evidence" element={<TribunalEvidencePage />} />
        <Route path="taskforce" element={<InterAgencyTaskforcePage />} />
        <Route path="directives" element={<CommandDirectivesPage />} />
        <Route path="geofence-qrf" element={<GeofencedQrfPage />} />
        <Route path="wall-sync" element={<SituationRoomSyncPage />} />
        <Route path="offline-sync" element={<OfflineSyncManagerPage />} />
        <Route path="device-telemetry" element={<DeviceTelemetryPage />} />
        <Route path="sms-gateway" element={<SmsGatewayParserPage />} />
        <Route path="crypto-ledger" element={<CryptographicAuditLedgerPage />} />
        <Route path="map" element={<MgmtMap />} />
        <Route path="sitrep" element={<MgmtSitRepFeed />} />
        <Route path="results" element={<MgmtResults />} />
        <Route path="incidents" element={<MgmtIncidents />} />
        <Route path="incident-command" element={<IncidentCommandPage />} />
        <Route path="turnout" element={<MgmtTurnout />} />
        <Route path="predictive" element={<PredictiveAnalyticsPage />} />
        <Route path="orders" element={<MgmtOrders />} />
        <Route path="units" element={<MgmtUnits />} />
        <Route path="communications" element={<ManagementCommunications />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route path="/igp" element={<PortalGate portalId="igp" />}>
        <Route index element={<Navigate to="overview" replace />} />
        <Route path="overview" element={<IGPOverview />} />
        <Route path="security" element={<IGPSecurity />} />
        <Route path="sitrep" element={<IGPSitReps />} />
        <Route path="incident-command" element={<IncidentCommandPage />} />
        <Route path="taskforce" element={<InterAgencyTaskforcePage />} />
        <Route path="directives" element={<CommandDirectivesPage />} />
        <Route path="geofence-qrf" element={<GeofencedQrfPage />} />
        <Route path="wall-sync" element={<SituationRoomSyncPage />} />
        <Route path="party-attribution" element={<PartyAttributionPage />} />
        <Route path="stakeholders" element={<StakeholderRegistryPage />} />
        <Route path="scenarios" element={<ScenarioPlanningPage />} />
        <Route path="tribunal-evidence" element={<TribunalEvidencePage />} />
        <Route path="offline-sync" element={<OfflineSyncManagerPage />} />
        <Route path="device-telemetry" element={<DeviceTelemetryPage />} />
        <Route path="sms-gateway" element={<SmsGatewayParserPage />} />
        <Route path="crypto-ledger" element={<CryptographicAuditLedgerPage />} />
        <Route path="results" element={<IGPResults />} />
        <Route path="hotspots" element={<IGPHotspots />} />
        <Route path="timeline" element={<IGPTimeline />} />
        <Route path="predictive" element={<PredictiveAnalyticsPage />} />
        <Route path="briefing" element={<IGPBriefing />} />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
