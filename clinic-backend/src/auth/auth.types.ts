export type StaffRole = 'admin' | 'doctor' | 'receptionist';

export interface AuthenticatedUser {
  userId: number;
  email: string;
  firstName: string;
  lastName: string;
  role: StaffRole;
}

export interface AccessTokenPayload {
  sub: number;
  role: StaffRole;
  type: 'access';
}

export interface AuthenticatedRequest {
  headers: {
    authorization?: string;
  };

  user?: AuthenticatedUser;
}
