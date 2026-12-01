import { prisma } from './common/prisma.service';
import { AuditService } from './common/audit.service';
import { LocationRulesService } from './common/location-rules.service';
import { AuthService } from './modules/auth/auth.service';
import { UsersService } from './modules/users/users.service';
import { WorkOrdersService } from './modules/work-orders/work-orders.service';
import { AssignmentsService } from './modules/assignments/assignments.service';
import { OperatorService } from './modules/operator/operator.service';
import { ScanningService } from './modules/operator/scanning.service';
import { OccurrencesService } from './modules/occurrences/occurrences.service';
import { HistoryService } from './modules/history/history.service';
import { DashboardService } from './modules/dashboard/dashboard.service';
import { ReportsService } from './modules/reports/reports.service';

const audit = new AuditService(prisma);
const locations = new LocationRulesService(prisma);

export const services = {
  prisma,
  auth: new AuthService(prisma, audit),
  users: new UsersService(prisma, audit),
  workOrders: new WorkOrdersService(prisma, audit, locations),
  assignments: new AssignmentsService(prisma, audit, locations),
  operator: new OperatorService(prisma, audit, locations),
  scanning: new ScanningService(prisma, audit),
  occurrences: new OccurrencesService(prisma, audit),
  history: new HistoryService(prisma),
  dashboard: new DashboardService(prisma),
  reports: new ReportsService(prisma),
  audit,
};
