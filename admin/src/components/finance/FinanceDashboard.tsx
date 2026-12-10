import type { FinanceSummary } from '../../types/finance.types';
import FinanceKpiCards from './FinanceKpiCards';
import FinanceCharts from './FinanceCharts';
export default function FinanceDashboard({ data }: { data: FinanceSummary }) { return <><FinanceKpiCards data={data}/><FinanceCharts data={data}/></>; }
