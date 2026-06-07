'use client';

import React, { useState } from 'react';
import AgentOnboardingWizard from '../components/AgentOnboardingWizard';

export default function AgentSignupPage() {
  const handleWizardComplete = () => {
    // After wizard completes, redirect to main portal to show dashboard
    window.location.href = '/agent-onboarding';
  };

  return (
    <AgentOnboardingWizard 
      flow="full"
      onOpenDashboard={handleWizardComplete} 
    />
  );
}
