import AnalyticsDashboard from './AnalyticsDashboard';
import type { AuthProfileResponse, AuthUser } from '../../types';

export default function AnalyticsModule({ user, profile, refresh }: { user: AuthUser; profile: AuthProfileResponse | null; refresh: number }) {
  return <div className="analytics-module">
    <header className="analytics-module-header"><div><p className="eyebrow">Pilotage de l'activité</p><h2>Analyses & statistiques</h2><p className="helper-text">Indicateurs calculés à partir des commandes et du catalogue disponibles.</p></div></header>
    <AnalyticsDashboard user={user} profile={profile} refresh={refresh} />
  </div>;
}
