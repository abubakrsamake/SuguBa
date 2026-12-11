import type { ReactNode } from 'react';
import type { AuthUser } from '../../types';
export default function AnalyticsAccessControl({ user, children }: { user:AuthUser; children:ReactNode }) {
 const allowed = user.role === 'ADMIN' || user.role === 'MERCHANT';
 return allowed ? <>{children}</> : <section className="panel content-panel" role="alert"><h3>Accès refusé</h3><p>Votre rôle ne permet pas de consulter les statistiques.</p></section>;
}
