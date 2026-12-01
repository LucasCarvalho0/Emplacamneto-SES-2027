export interface AuthUser {
  id: string;
  name: string;
  role: 'ADMIN' | 'OPERATOR';
  email: string | null;
  registrationNumber: string | null;
}
