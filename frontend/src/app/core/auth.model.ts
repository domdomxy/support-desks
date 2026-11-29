export type Role = 'ADMIN' | 'USER';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  /** Sites this person let open without the "Leaving Support desk" prompt. Missing in sessions saved before it existed. */
  trustedHosts?: string[];
}

export interface AuthResponse {
  token: string;
  user: User;
}
