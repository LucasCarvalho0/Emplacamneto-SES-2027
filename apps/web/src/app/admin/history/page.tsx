import { HistorySearch } from '@/components/history-search';
import { PageTitle } from '@/components/page-title';

export default function HistoryPage() {
  return (<><PageTitle title="Histórico de Emplacamentos" subtitle="Quem emplacou, quando, em qual OS, com qual chassi/placa e se houve ocorrência." /><HistorySearch /></>);
}
