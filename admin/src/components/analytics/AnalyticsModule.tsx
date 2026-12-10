import AnalyticsDashboard from './AnalyticsDashboard';
import type { AuthProfileResponse, AuthUser } from '../../types';

export default function AnalyticsModule({ user, profile, refresh }: { user: AuthUser; profile: AuthProfileResponse | null; refresh: number }) {
  return <div className="analytics-module">
    <AnalyticsDashboard user={user} profile={profile} refresh={refresh} />
  </div>;
}
