export type AgentSubscriptionPlan = {
  id: string;
  label: string;
  rank: number;
  isPaid: boolean;
  durationDays: number;
  amount: number;
  description: string;
  features: string[];
};

export const AGENT_SUBSCRIPTION_PLANS: AgentSubscriptionPlan[] = [
  {
    id: 'free',
    label: 'Free',
    rank: 0,
    isPaid: false,
    durationDays: 0,
    amount: 0,
    description: 'Start free and build your AJIX agent profile.',
    features: ['Create agent account', 'Preview dashboard access', 'Upgrade to publish hostels'],
  },
  {
    id: 'pro',
    label: 'Pro',
    rank: 1,
    isPaid: true,
    durationDays: 365,
    amount: 50,
    description: 'Starter growth plan for smaller agencies.',
    features: ['List up to 3 hostels', 'Basic homepage visibility', 'Manage bookings', 'Standard support'],
  },
  {
    id: 'plus',
    label: 'Plus',
    rank: 2,
    isPaid: true,
    durationDays: 365,
    amount: 150,
    description: 'Scale-up plan for growing agencies.',
    features: ['List up to 10 hostels', 'Priority listing placement', 'Faster support', 'Agent dashboard analytics'],
  },
  {
    id: 'elite',
    label: 'Elite',
    rank: 3,
    isPaid: true,
    durationDays: 365,
    amount: 250,
    description: 'High-visibility plan for established agencies.',
    features: ['List up to 20 hostels', 'Premium homepage placement', 'Priority support', 'Campaign highlight'],
  },
  {
    id: 'unlimited',
    label: 'Unlimited',
    rank: 4,
    isPaid: true,
    durationDays: 365,
    amount: 450,
    description: 'Unlimited listing access for established agencies.',
    features: ['List unlimited hostels', 'All visibility benefits', 'Dedicated support', 'Annual growth review'],
  },
];

export function findPlanById(planId: string): AgentSubscriptionPlan | null {
  return AGENT_SUBSCRIPTION_PLANS.find((plan) => plan.id === planId) || null;
}

export function findAgentPlanByLabel(planLabel: string): AgentSubscriptionPlan | null {
  const normalized = planLabel?.trim().toLowerCase();
  if (!normalized) {
    return null;
  }
  return (
    AGENT_SUBSCRIPTION_PLANS.find((plan) => normalized.includes(plan.label.toLowerCase())) ||
    AGENT_SUBSCRIPTION_PLANS.find((plan) => plan.id === normalized) ||
    null
  );
}

export function getAgentPlanCapacity(planId: string): number {
  switch (planId) {
    case 'pro':
      return 3;
    case 'plus':
      return 10;
    case 'elite':
      return 20;
    case 'unlimited':
      return 999;
    default:
      return 0;
  }
}

export type StudentSubscriptionPlan = {
  id: string;
  label: string;
  rank: number;
  isPaid: boolean;
  durationDays: number;
  amount: number;
  description: string;
  features: string[];
};

export const STUDENT_SUBSCRIPTION_PLANS: StudentSubscriptionPlan[] = [
  {
    id: 'member_7day',
    label: 'Quick Peek',
    rank: 1,
    isPaid: true,
    durationDays: 7,
    amount: 10,
    description: 'One-week access to unlock hostel contacts.',
    features: [
      'Full access for 7 days',
      'Unlock all hostel contact details',
      'Compare options at your pace',
      'Periodic rating updates',
    ],
  },
  {
    id: 'member_30day',
    label: 'Campus Explorer',
    rank: 2,
    isPaid: true,
    durationDays: 30,
    amount: 20,
    description: 'One-month access for thorough hostel exploration.',
    features: [
      'Full access for 30 days',
      'Unlock all hostel contact details',
      'Compare options at your pace',
      'Periodic rating updates',
    ],
  },
  {
    id: 'member_356day',
    label: 'Year Pass',
    rank: 3,
    isPaid: true,
    durationDays: 365,
    amount: 30,
    description: 'Annual access with all premium benefits.',
    features: [
      'Full access for 12 months',
      'Unlock all hostel contact details',
      'Compare options at your pace',
      'Periodic rating updates',
      'Priority support',
      'Exclusive hostel promotions',
    ],
  },
];

export function findStudentPlanById(planId: string): StudentSubscriptionPlan | null {
  return STUDENT_SUBSCRIPTION_PLANS.find((plan) => plan.id === planId) || null;
}
