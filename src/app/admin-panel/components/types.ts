export type ListingStatus = 'active' | 'pending' | 'rejected' | 'draft' | 'booked' | 'halted';
export type AgentStatus = 'active' | 'suspended' | 'pending';

export type AdminListing = {
  id: string;
  name: string;
  school: string;
  location: string;
  distance: string;
  price: string;
  period: string;
  rating: number | null;
  reviewCount: number;
  roomTypes: string[];
  amenities: string[];
  rules?: string[];
  roomDetails?: {
    id: string;
    type: string;
    price: string;
    period?: string;
    totalRooms: number;
    amenities: string[];
    photos: string[];
  }[];
  available: number;
  totalRooms: number;
  verified: boolean;
  status: ListingStatus;
  haltReason?: string;
  flagged: boolean;
  source: 'catalog' | 'agent';
  submittedAt: string;
  updatedAt: string;
  image: string;
  imageAlt: string;
  tag: string | null;
  tagColor: string;
  agentId: string;
  agentName: string;
  agentPhone: string;
  agentWhatsApp: string;
  agentEmail: string;
};

export type AdminAgent = {
  id: string;
  name: string;
  email: string;
  phone: string;
  schools: string[];
  listings: number;
  verified: boolean;
  status: AgentStatus;
  joinDate: string;
  avgRating: number | null;
  lastActivityAt: string;
};

export type AdminActivity = {
  id: string;
  type:
    | 'approval'
    | 'rejection'
    | 'new-listing'
    | 'new-agent'
    | 'agent-update'
    | 'halt'
    | 'flag'
    | 'school'
    | 'booking'
    | 'session';
  message: string;
  sub: string;
  createdAt: string;
};

export type AdminDashboardData = {
  listings: AdminListing[];
  agents: AdminAgent[];
  bookings?: Array<{
    id: string;
    listingId: string;
    listingName: string;
    roomType: string;
    roomSelections: Array<{
      roomId: string;
      roomType: string;
      quantity: number;
      unitPrice: number | null;
      period: string;
      subtotal: number | null;
    }>;
    requestedRooms: number;
    totalAmount: number | null;
    studentName: string;
    studentPhone: string;
    note: string;
    status: 'pending' | 'accepted' | 'released' | 'rejected' | 'cancelled';
    createdAt: string;
    updatedAt: string;
    respondedAt?: string;
  }>;
  studentOverview?: {
    totalAccounts: number;
    totalSavedHostels: number;
    activeStudents: number;
    recentAccounts: Array<{
      email: string;
      fullName: string;
      phone: string;
      savedHostels: number;
      createdAt: string;
      updatedAt: string;
    }>;
  };
  schools: string[];
  activities: AdminActivity[];
  updatedAt: string;
};

export type AdminDashboardResponse = {
  ok: boolean;
  error?: string;
  data?: AdminDashboardData;
};

export type AdminAgentSubscription = {
  id: string;
  agentId: string;
  status: 'active' | 'inactive';
  source: 'default' | 'manual' | 'trial' | 'subscription';
  startsAt: string;
  endsAt: string | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminAgentRenewalRequest = {
  id: string;
  agentId: string;
  planLabel: string;
  durationDays: number;
  amount: number;
  promoCode?: string;
  paymentMethod: 'mobile_money' | 'bank_transfer' | 'cash' | 'other';
  paymentReference: string;
  proofImageUrl?: string;
  note?: string;
  status: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  agentTransactionId?: string;
  agentTransactionProofImageUrl?: string;
  transactionSubmittedAt?: string;
  activatedAt?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminAgentBenefitGrant = {
  id: string;
  agentId: string;
  benefitType: 'trial' | 'promo';
  durationDays: number;
  promoCode?: string;
  note?: string;
  startsAt: string;
  endsAt: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminContactUnlock = {
  id: string;
  viewerKey: string;
  scope: 'global' | 'listing';
  listingId?: string;
  source: 'manual' | 'payment' | 'promo' | 'dev';
  startsAt: string;
  endsAt: string | null;
  note?: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminMonetizationData = {
  agentSubscriptions: AdminAgentSubscription[];
  recentUnlocks: AdminContactUnlock[];
  renewalRequests: AdminAgentRenewalRequest[];
  benefitGrants: AdminAgentBenefitGrant[];
  studentAccessRequests: AdminStudentAccessRequest[];
};

export type AdminStudentAccessRequest = {
  id: string;
  viewerKey: string;
  actorType: 'guest' | 'student';
  studentEmail?: string;
  guestName?: string;
  guestPhone?: string;
  guestEmail?: string;
  planId: 'guest_7day' | 'member_annual';
  planLabel: string;
  durationDays: number;
  amount: number;
  paymentReference: string;
  note?: string;
  status: 'pending' | 'accepted' | 'transaction_submitted' | 'activated' | 'rejected';
  adminPaymentPhone?: string;
  adminPaymentInstructions?: string;
  studentTransactionId?: string;
  studentTransactionProofImageUrl?: string;
  transactionSubmittedAt?: string;
  activatedAt?: string;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminMonetizationResponse = {
  ok: boolean;
  error?: string;
  data?: AdminMonetizationData;
};
