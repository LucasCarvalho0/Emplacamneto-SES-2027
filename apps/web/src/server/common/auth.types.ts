export interface AuthUser {
  id: string;
  name: string;
  role: 'ADMIN' | 'OPERATOR';
  shift: 'FIRST' | 'SECOND' | null;
  email: string | null;
  registrationNumber: string | null;
}
