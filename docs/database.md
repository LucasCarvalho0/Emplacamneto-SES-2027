# Banco de dados

Modelo completo em `prisma/schema.prisma`. Pontos-chave:
- `User.registrationNumber` e `User.email` únicos. `Vehicle.vin` único.
- `WorkOrderVehicle`: único `(workOrderId, vehicleId)` e `(workOrderId, plate)`.
- Índices parciais (em `prisma/sql/extra.sql`): um chassi só em UMA linha ativa; uma única `VehicleAssignment` ativa por linha.
- Triggers de imutabilidade (mesmo arquivo).
- Nenhuma exclusão em cascata de histórico; apenas `Session` cascateia do usuário.
- Backup: `pg_dump` diário (ex.: `docker compose exec db pg_dump -U $POSTGRES_USER $POSTGRES_DB > backup.sql`), retenção externa ao servidor e teste periódico de restauração.
