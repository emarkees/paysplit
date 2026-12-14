export type KycStatus =
  | 'not_started'
  | 'in_progress'
  | 'pending_review'
  | 'action_required'
  | 'approved'
  | 'rejected'
  | 're_verification_required';

export interface AuthenticatedCustomer {
  sub: string;
  email: string;
  tokenType: 'customer';
  emailVerified: boolean;
  kycStatus: KycStatus;
}

export interface AuthenticatedAdmin {
  sub: string;
  email: string;
  tokenType: 'admin';
  role: 'admin' | 'super_admin';
}
