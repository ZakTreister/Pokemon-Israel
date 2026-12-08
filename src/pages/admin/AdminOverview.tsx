import { useEffect, useState } from 'react';
import {
  getOverview,
  type AdminOverviewSummary,
} from '../../features/overview/overviewService';
import { AdminIndicators } from '../../features/overview/components/OverviewIndicators';
import { requestError } from '../../utils/requestError';

export default function AdminOverview() {
  const [summary, setSummary] = useState<AdminOverviewSummary | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getOverview()
      .then((data) => {
        if (active && data.role === 'admin') setSummary(data);
      })
      .catch((e) => {
        if (active) setError(requestError(e));
      });
    return () => {
      active = false;
    };
  }, []);
  const isLoading = !summary && !error;
  return (
    <div>
      <h2 className="text-2xl font-extrabold text-foreground mb-6">
        סקירה כללית
      </h2>

      {error && <p role="alert">{error}</p>}
      {isLoading ? (
        <div className="animate-pulse text-center py-12">טוען נתונים...</div>
      ) : summary ? (
        <AdminIndicators summary={summary} />
      ) : null}
    </div>
  );
}
