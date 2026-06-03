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
    description: 'Start free and create your AJIX agent account.',
    features: [
      'Create agent account',
    ],
  },
  {
    id: 'pro',
    label: 'Pro',
    rank: 1,
    isPaid: true,
    durationDays: 365,
    amount: 199,
    description: 'Annual starter growth plan for active agents.',
    features: [
      'Create agent account',
      'Agent profile on AJIX',
      'List up to 1 hostel',
      'Basic listing visibility',
    ],
  },
  {
    id: 'plus',
    label: 'Plus',
    rank: 2,
    isPaid: true,
    durationDays: 365,
    amount: 399,
    description: 'Annual scale-up plan for growing agencies.',
    features: [
      'Create agent account',
      'Agent profile on AJIX',
      'List up to 1 hostel',
      'Basic listing visibility',
      'List up to 5 hostels',
      'Priority listing placement',
      'Faster support response',
    ],
  },
  {
    id: 'elite',
    label: 'Elite',
    rank: 3,
    isPaid: true,
    durationDays: 365,
    amount: 599,
    description: 'Full annual visibility with maximum promotion.',
    features: [
      'Create agent account',
      'Agent profile on AJIX',
      'List up to 1 hostel',
      'Basic listing visibility',
      'List up to 5 hostels',
      'Priority listing placement',
      'Faster support response',
      'List unlimited hostels',
      'Semester campaign visibility',
      'Annual spotlight support',
    ],
  },
];

export function findPlanById(planId: string): AgentSubscriptionPlan | null {
  return AGENT_SUBSCRIPTION_PLANS.find((plan) => plan.id === planId) || null;
}
