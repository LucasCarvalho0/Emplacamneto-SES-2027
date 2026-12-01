import { HistorySearch } from '@/components/history-search';
import { PageTitle } from '@/components/page-title';

export default function SearchPage() {
  return (<><PageTitle title="Pesquisa de Veículos" subtitle="Consulta rápida por chassi, placa ou operador." /><HistorySearch compact /></>);
}
