# Regras de negócio

**Importação:** upload → leitura (abas RETIRA CHAVE / NÃO RETIRA CHAVE; ordem de checagem evita confundir "NÃO RETIRA") → validação → pré-visualização persistida no servidor (`ImportBatch`) → confirmação em transação. Nada é corrigido automaticamente. Duplicidade invalida TODAS as linhas envolvidas. Chassi já em OS aberta é bloqueado (também por índice parcial único no banco).

**Distribuição:** só operadores ativos e selecionados; só veículos `PENDING`; por categoria; blocos contíguos na ordem de rota; diferença máx. 1 (40/3 → 14,13,13). Categoria sem operador selecionado permanece pendente (aviso). Reatribuição individual só em `ASSIGNED`, com motivo e auditoria.

**Rota:** pátio interno → áreas externas → vagas sem classificação; ordenação natural (BL20 < BL100). A classificação vem de `LocationRule` (regex + prioridade), configurável. O seed traz exemplos (`^BL\d+$` externa, `^[A-Z]\d+$` interna) — REVISE.

**Leitura (coletor):** 1ª leitura (ASSIGNED→IN_PROGRESS, cria `VehicleService`); 2ª leitura registra `secondReadAt` e pede confirmação; `CONFIRMAR CONCLUSÃO` exige 1ª+2ª leitura do mesmo operador. Mensagens de bloqueio conforme especificação. Sem resposta do servidor nada é considerado registrado.

**Separação física das placas:** antes da primeira leitura do coletor, o operador separa as placas de sua OS/categoria por faixa dos dois últimos dígitos (00–09, 10–19, …, 90–99). Dentro de cada faixa, a lista segue a rota por localização: pátio interno, depois áreas externas/BLs, com ordenação natural da vaga; placas na mesma vaga ficam em ordem alfabética. Cada placa pode ser confirmada como encontrada ou marcada como não encontrada. As não encontradas permanecem pendentes e aparecem no acompanhamento administrativo. A separação só é encerrada quando todas as placas daquela atribuição foram encontradas; o backend também bloqueia o início do emplacamento até esse encerramento.

**Fora de vaga:** ASSIGNED→OUT_OF_SLOT + ocorrência. Admin informa nova vaga (histórico em `LocationHistory`) e encerra → volta a ASSIGNED e reordena na lista. Ocorrência nunca é apagada.

**Encerramento:** só sem pendências (concluídos, sem andamento, sem fora de vaga aberto). Gera `ServiceClosure` imutável; fecha a OS quando todas as atribuições terminam.

**Limite conhecido:** a 2ª leitura confirma o CHASSI, não a placa física instalada. Prever leitura do código da placa para conferir o par.
